import type {
  StudioCameraOrientationDTO,
  StudioEnvironmentOptionDTO,
} from '@application/dtos/StudioEnvironmentDTO';
import { slugify } from '@shared/utils/slugify';

export type StudioStatusKind = 'idle' | 'loading' | 'success' | 'error';

export interface CreateEnvironmentFormPayload {
  readonly name: string;
  readonly id: string;
  readonly file: File;
}

export interface StudioEnvironmentViewHandlers {
  onSelectEnvironment(environmentId: string): void;
  onSaveEnvironment(): void;
  onCreateEnvironment(payload: CreateEnvironmentFormPayload): void;
  onReplacePanorama(file: File): void;
  onSetInitialCamera(): void;
}

export class StudioEnvironmentView {
  private readonly selectEl: HTMLSelectElement | null;
  private readonly newBtn: HTMLButtonElement | null;
  private readonly saveBtn: HTMLButtonElement | null;
  private readonly replacePanoramaBtn: HTMLButtonElement | null;
  private readonly replacePanoramaInput: HTMLInputElement | null;
  private readonly setInitialCameraBtn: HTMLButtonElement | null;
  private readonly initialCameraInfoEl: HTMLElement | null;
  private readonly statusEl: HTMLElement | null;

  private readonly modalEl: HTMLElement | null;
  private readonly formEl: HTMLFormElement | null;
  private readonly nameInput: HTMLInputElement | null;
  private readonly idInput: HTMLInputElement | null;
  private readonly fileInput: HTMLInputElement | null;
  private readonly feedbackEl: HTMLElement | null;
  private readonly cancelBtn: HTMLButtonElement | null;
  private readonly submitBtn: HTMLButtonElement | null;

  private idManuallyEdited = false;

  constructor(private readonly doc: Document = document) {
    this.selectEl = this.doc.getElementById('studio-env-select') as HTMLSelectElement | null;
    this.newBtn = this.doc.getElementById('studio-new-env-btn') as HTMLButtonElement | null;
    this.saveBtn = this.doc.getElementById('studio-save-env-btn') as HTMLButtonElement | null;
    this.replacePanoramaBtn = this.doc.getElementById(
      'studio-replace-panorama-btn',
    ) as HTMLButtonElement | null;
    this.replacePanoramaInput = this.doc.getElementById(
      'studio-replace-panorama-input',
    ) as HTMLInputElement | null;
    this.setInitialCameraBtn = this.doc.getElementById(
      'studio-set-initial-camera-btn',
    ) as HTMLButtonElement | null;
    this.initialCameraInfoEl = this.doc.getElementById('studio-initial-camera-info');
    this.statusEl = this.doc.getElementById('studio-env-status');

    this.modalEl = this.doc.getElementById('studio-new-env-modal');
    this.formEl = this.doc.getElementById('studio-new-env-form') as HTMLFormElement | null;
    this.nameInput = this.doc.getElementById('new-env-name-input') as HTMLInputElement | null;
    this.idInput = this.doc.getElementById('new-env-id-input') as HTMLInputElement | null;
    this.fileInput = this.doc.getElementById('new-env-file-input') as HTMLInputElement | null;
    this.feedbackEl = this.doc.getElementById('new-env-feedback');
    this.cancelBtn = this.doc.getElementById('new-env-cancel-btn') as HTMLButtonElement | null;
    this.submitBtn = this.doc.getElementById('new-env-submit-btn') as HTMLButtonElement | null;
  }

  bind(handlers: StudioEnvironmentViewHandlers): void {
    this.selectEl?.addEventListener('change', () => {
      const selectedId = this.selectEl?.value ?? '';
      if (selectedId) {
        handlers.onSelectEnvironment(selectedId);
      }
    });

    this.saveBtn?.addEventListener('click', () => {
      handlers.onSaveEnvironment();
    });

    this.newBtn?.addEventListener('click', () => {
      this.openCreateModal();
    });

    this.replacePanoramaBtn?.addEventListener('click', () => {
      this.replacePanoramaInput?.click();
    });

    this.setInitialCameraBtn?.addEventListener('click', () => {
      handlers.onSetInitialCamera();
    });

    this.replacePanoramaInput?.addEventListener('change', () => {
      const file = this.replacePanoramaInput?.files?.[0];
      if (!file) return;
      handlers.onReplacePanorama(file);
      if (this.replacePanoramaInput) {
        this.replacePanoramaInput.value = '';
      }
    });

    this.cancelBtn?.addEventListener('click', () => {
      this.closeCreateModal();
    });

    this.modalEl?.addEventListener('click', (event) => {
      if (event.target === this.modalEl && !this.submitBtn?.disabled) {
        this.closeCreateModal();
      }
    });

    this.nameInput?.addEventListener('input', () => {
      if (!this.idManuallyEdited && this.idInput && this.nameInput) {
        this.idInput.value = slugify(this.nameInput.value);
      }
    });

    this.idInput?.addEventListener('input', () => {
      this.idManuallyEdited = Boolean(this.idInput?.value.trim());
    });

    this.formEl?.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = this.nameInput?.value.trim() ?? '';
      const id = this.idInput?.value.trim() ?? '';
      const file = this.fileInput?.files?.[0];

      if (!name) {
        this.setModalFeedback('Informe o nome do ambiente.', true);
        return;
      }

      if (!file) {
        this.setModalFeedback('Selecione uma imagem equiretangular 360°.', true);
        return;
      }

      handlers.onCreateEnvironment({ name, id, file });
    });
  }

  renderEnvironmentOptions(
    options: readonly StudioEnvironmentOptionDTO[],
    activeId: string,
  ): void {
    if (!this.selectEl) return;

    this.selectEl.innerHTML = '';
    for (const option of options) {
      const optEl = this.doc.createElement('option');
      optEl.value = option.id;
      optEl.textContent = `${option.name} (${option.id})`;
      optEl.selected = option.id === activeId;
      this.selectEl.appendChild(optEl);
    }
  }

  renderInitialCameraInfo(orientation: StudioCameraOrientationDTO): void {
    if (!this.initialCameraInfoEl) return;
    const fovPart =
      typeof orientation.fov === 'number' ? ` | FOV ${Math.round(orientation.fov)}°` : '';
    this.initialCameraInfoEl.textContent = `Câmera inicial: Yaw ${orientation.yawDeg}° | Pitch ${orientation.pitchDeg}°${fovPart}`;
  }

  setStatus(message: string, kind: StudioStatusKind = 'idle'): void {
    if (!this.statusEl) return;
    this.statusEl.textContent = message;
    this.statusEl.classList.remove('is-loading', 'is-success', 'is-error');
    if (kind !== 'idle') {
      this.statusEl.classList.add(`is-${kind}`);
    }
  }

  setBusy(busy: boolean): void {
    if (this.selectEl) this.selectEl.disabled = busy;
    if (this.newBtn) this.newBtn.disabled = busy;
    if (this.saveBtn) this.saveBtn.disabled = busy;
    if (this.replacePanoramaBtn) this.replacePanoramaBtn.disabled = busy;
    if (this.setInitialCameraBtn) this.setInitialCameraBtn.disabled = busy;
    if (this.submitBtn) this.submitBtn.disabled = busy;
    if (this.cancelBtn) this.cancelBtn.disabled = busy;
  }

  openCreateModal(): void {
    this.idManuallyEdited = false;
    this.formEl?.reset();
    this.setModalFeedback('', false);
    this.modalEl?.classList.remove('is-hidden');
    this.nameInput?.focus();
  }

  closeCreateModal(): void {
    this.modalEl?.classList.add('is-hidden');
    this.setModalFeedback('', false);
  }

  setModalFeedback(message: string, isError: boolean): void {
    if (!this.feedbackEl) return;
    this.feedbackEl.textContent = message;
    this.feedbackEl.classList.toggle('is-error', isError);
  }
}
