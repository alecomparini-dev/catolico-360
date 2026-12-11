import {
  getStudioSectionDefinition,
  type StudioInteractionMode,
  type StudioSectionId,
  type StudioWorkspaceState,
} from '@domain/value-objects/StudioWorkspace';

export interface StudioWorkspaceViewHandlers {
  onSelectSection(sectionId: StudioSectionId): void;
  onSetWalkTestMode(enabled: boolean): void;
  onToggleWalkTestMode(): void;
  onToggleInspector(): void;
}

const VALID_SECTION_IDS: ReadonlySet<string> = new Set<StudioSectionId>([
  'environment',
  'floor',
  'objects',
  'interactions',
  'reflections',
  'lighting',
  'avatar',
]);

function isEditableKeyboardTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  return target.isContentEditable;
}

export class StudioWorkspaceView {
  private readonly controlPanelEl: HTMLElement | null;
  private readonly panelToggleBtn: HTMLButtonElement | null;
  private readonly panelToggleLabel: HTMLElement | null;
  private readonly editModeBtn: HTMLButtonElement | null;
  private readonly editModeLabelEl: HTMLElement | null;
  private readonly walkModeBtn: HTMLButtonElement | null;
  private readonly inspectorTitleEl: HTMLElement | null;
  private readonly inspectorSubtitleEl: HTMLElement | null;
  private readonly modalEl: HTMLElement | null;
  private readonly sectionButtons: HTMLButtonElement[];
  private readonly sectionPanels: HTMLElement[];

  constructor(private readonly doc: Document = document) {
    this.controlPanelEl = this.doc.getElementById('control-panel');
    this.panelToggleBtn = this.doc.getElementById(
      'studio-panel-toggle-btn',
    ) as HTMLButtonElement | null;
    this.panelToggleLabel = this.doc.getElementById('studio-panel-toggle-label');
    this.editModeBtn = this.doc.getElementById('studio-mode-edit-btn') as HTMLButtonElement | null;
    this.editModeLabelEl = this.doc.getElementById('studio-mode-edit-label');
    this.walkModeBtn = this.doc.getElementById('studio-mode-walk-btn') as HTMLButtonElement | null;
    this.inspectorTitleEl = this.doc.getElementById('studio-inspector-title');
    this.inspectorSubtitleEl = this.doc.getElementById('studio-inspector-subtitle');
    this.modalEl = this.doc.getElementById('studio-new-env-modal');

    this.sectionButtons = Array.from(
      this.doc.querySelectorAll<HTMLButtonElement>('[data-studio-section-btn]'),
    );
    this.sectionPanels = Array.from(
      this.doc.querySelectorAll<HTMLElement>('[data-studio-section-panel]'),
    );
  }

  bind(handlers: StudioWorkspaceViewHandlers): void {
    for (const button of this.sectionButtons) {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        const rawId = button.dataset.studioSectionBtn ?? '';
        if (VALID_SECTION_IDS.has(rawId)) {
          handlers.onSelectSection(rawId as StudioSectionId);
        }
      });
    }

    this.editModeBtn?.addEventListener('click', (event) => {
      event.stopPropagation();
      handlers.onSetWalkTestMode(false);
    });

    this.walkModeBtn?.addEventListener('click', (event) => {
      event.stopPropagation();
      handlers.onSetWalkTestMode(true);
    });

    this.panelToggleBtn?.addEventListener('click', (event) => {
      event.stopPropagation();
      handlers.onToggleInspector();
    });

    this.doc.addEventListener('keydown', (event) => {
      if (event.code !== 'Space' || event.repeat || event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }
      if (isEditableKeyboardTarget(event.target)) {
        return;
      }
      if (this.modalEl && !this.modalEl.classList.contains('is-hidden')) {
        return;
      }
      event.preventDefault();
      handlers.onToggleWalkTestMode();
    });
  }

  render(state: StudioWorkspaceState, resolvedMode: StudioInteractionMode): void {
    const activeDef = getStudioSectionDefinition(state.activeSection);
    const editTargetDef = activeDef.supportsEditMode
      ? activeDef
      : getStudioSectionDefinition(state.lastEditableSection);

    this.doc.body.dataset.interactionMode = resolvedMode;

    for (const button of this.sectionButtons) {
      const isSelected = button.dataset.studioSectionBtn === state.activeSection;
      button.classList.toggle('is-active', isSelected);
      button.setAttribute('aria-selected', String(isSelected));
    }

    for (const panel of this.sectionPanels) {
      const panelSections = (panel.dataset.studioSectionPanel ?? '').split(/\s+/);
      const isVisible = panelSections.includes(state.activeSection);
      panel.classList.toggle('is-active', isVisible);
      panel.hidden = !isVisible;
    }

    if (this.inspectorTitleEl) {
      this.inspectorTitleEl.textContent = activeDef.label;
    }

    if (this.inspectorSubtitleEl) {
      this.inspectorSubtitleEl.textContent = activeDef.subtitle;
    }

    const isEditingCanvas = !state.isWalkTestMode && activeDef.supportsEditMode;

    if (this.editModeLabelEl) {
      this.editModeLabelEl.textContent = editTargetDef.editActionLabel;
    }

    if (this.editModeBtn) {
      this.editModeBtn.classList.toggle('is-active', isEditingCanvas);
      this.editModeBtn.setAttribute('aria-pressed', String(isEditingCanvas));
    }

    if (this.walkModeBtn) {
      this.walkModeBtn.classList.toggle('is-active', state.isWalkTestMode);
      this.walkModeBtn.setAttribute('aria-pressed', String(state.isWalkTestMode));
    }

    if (this.controlPanelEl) {
      this.controlPanelEl.classList.toggle('is-collapsed', !state.isInspectorOpen);
    }

    if (this.panelToggleBtn) {
      this.panelToggleBtn.classList.toggle('is-open', state.isInspectorOpen);
      this.panelToggleBtn.setAttribute('aria-expanded', String(state.isInspectorOpen));
    }

    if (this.panelToggleLabel) {
      this.panelToggleLabel.textContent = state.isInspectorOpen ? 'Ocultar' : 'Painel';
    }
  }
}
