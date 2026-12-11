import type { IStudioInteractionPort } from '@application/ports/ISceneRuntimePort';
import {
  createInitialStudioWorkspaceState,
  resolveStudioInteractionMode,
  selectStudioSection,
  setStudioWalkTestMode,
  toggleStudioInspector,
  toggleStudioWalkTestMode,
  type StudioSectionId,
  type StudioWorkspaceState,
} from '@domain/value-objects/StudioWorkspace';
import type { StudioWorkspaceView } from '@presentation/views/StudioWorkspaceView';

export interface StudioWorkspaceControllerDeps {
  readonly view: StudioWorkspaceView;
  readonly interactionPort: IStudioInteractionPort;
  readonly initialSection?: StudioSectionId;
  readonly onSectionChange?: (sectionId: StudioSectionId) => void;
}

export class StudioWorkspaceController {
  private state: StudioWorkspaceState;

  constructor(private readonly deps: StudioWorkspaceControllerDeps) {
    this.state = createInitialStudioWorkspaceState(deps.initialSection ?? 'floor');
  }

  init(): void {
    this.deps.view.bind({
      onSelectSection: (sectionId) => {
        this.applyState(selectStudioSection(this.state, sectionId));
      },
      onSetWalkTestMode: (enabled) => {
        this.applyState(setStudioWalkTestMode(this.state, enabled));
      },
      onToggleWalkTestMode: () => {
        this.applyState(toggleStudioWalkTestMode(this.state));
      },
      onToggleInspector: () => {
        this.applyState(toggleStudioInspector(this.state));
      },
    });

    this.sync();
  }

  getState(): StudioWorkspaceState {
    return this.state;
  }

  private applyState(nextState: StudioWorkspaceState): void {
    this.state = nextState;
    this.sync();
  }

  private sync(): void {
    const resolvedMode = resolveStudioInteractionMode(this.state);
    this.deps.interactionPort.setInteractionMode(resolvedMode);
    this.deps.onSectionChange?.(this.state.activeSection);
    this.deps.view.render(this.state, resolvedMode);
  }
}
