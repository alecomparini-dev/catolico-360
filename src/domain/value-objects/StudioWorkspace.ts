export type StudioInteractionMode = 'mark' | 'walk' | 'mirror' | 'occluder' | 'interaction';

export type StudioSectionId =
  | 'environment'
  | 'floor'
  | 'objects'
  | 'interactions'
  | 'reflections'
  | 'lighting'
  | 'avatar';

export interface StudioSectionDefinition {
  readonly id: StudioSectionId;
  readonly label: string;
  readonly shortLabel: string;
  readonly editActionLabel: string;
  readonly subtitle: string;
  readonly defaultInteractionMode: StudioInteractionMode;
  readonly supportsEditMode: boolean;
}

export const STUDIO_SECTIONS: readonly StudioSectionDefinition[] = [
  {
    id: 'environment',
    label: 'Ambiente',
    shortLabel: 'Ambiente',
    editActionLabel: 'Ambiente',
    subtitle: 'Gerencie a imagem 360° e a câmera inicial deste ambiente.',
    defaultInteractionMode: 'walk',
    supportsEditMode: false,
  },
  {
    id: 'floor',
    label: 'Chão',
    shortLabel: 'Chão',
    editActionLabel: 'Editar Chão',
    subtitle: 'Clique nos cantos do piso para plotar e ajustar a área caminhável.',
    defaultInteractionMode: 'mark',
    supportsEditMode: true,
  },
  {
    id: 'objects',
    label: 'Objetos 3D',
    shortLabel: 'Objetos',
    editActionLabel: 'Editar Objetos',
    subtitle: 'Marque móveis, pilares ou silhuetas para o avatar passar por trás.',
    defaultInteractionMode: 'occluder',
    supportsEditMode: true,
  },
  {
    id: 'interactions',
    label: 'Interações',
    shortLabel: 'Interações',
    editActionLabel: 'Editar Interações',
    subtitle: 'Crie zonas 3D interativas e defina o raio de aproximação do avatar.',
    defaultInteractionMode: 'interaction',
    supportsEditMode: true,
  },
  {
    id: 'reflections',
    label: 'Reflexos',
    shortLabel: 'Reflexos',
    editActionLabel: 'Editar Reflexos',
    subtitle: 'Demarque espelhos, vidros ou telas para refletir o avatar.',
    defaultInteractionMode: 'mirror',
    supportsEditMode: true,
  },
  {
    id: 'lighting',
    label: 'Iluminação',
    shortLabel: 'Luz',
    editActionLabel: 'Iluminação',
    subtitle: 'Configure luz do sol, iluminação interna, abajur e sombras do avatar.',
    defaultInteractionMode: 'walk',
    supportsEditMode: false,
  },
  {
    id: 'avatar',
    label: 'Avatar & Câmera',
    shortLabel: 'Avatar',
    editActionLabel: 'Avatar',
    subtitle: 'Ajuste escala, velocidade, modelo do avatar e enquadramento.',
    defaultInteractionMode: 'walk',
    supportsEditMode: false,
  },
] as const;

export interface StudioWorkspaceState {
  readonly activeSection: StudioSectionId;
  readonly lastEditableSection: StudioSectionId;
  readonly isWalkTestMode: boolean;
  readonly isInspectorOpen: boolean;
}

export function getStudioSectionDefinition(sectionId: StudioSectionId): StudioSectionDefinition {
  const found = STUDIO_SECTIONS.find((section) => section.id === sectionId);
  return found ?? STUDIO_SECTIONS[0];
}

export function createInitialStudioWorkspaceState(
  initialSection: StudioSectionId = 'floor',
): StudioWorkspaceState {
  const def = getStudioSectionDefinition(initialSection);
  const lastEditableSection: StudioSectionId = def.supportsEditMode ? def.id : 'floor';

  return {
    activeSection: def.id,
    lastEditableSection,
    isWalkTestMode: !def.supportsEditMode,
    isInspectorOpen: true,
  };
}

export function resolveStudioInteractionMode(state: StudioWorkspaceState): StudioInteractionMode {
  if (state.isWalkTestMode) {
    return 'walk';
  }
  const activeDef = getStudioSectionDefinition(state.activeSection);
  return activeDef.defaultInteractionMode;
}

export function selectStudioSection(
  state: StudioWorkspaceState,
  sectionId: StudioSectionId,
): StudioWorkspaceState {
  const targetDef = getStudioSectionDefinition(sectionId);
  return {
    activeSection: targetDef.id,
    lastEditableSection: targetDef.supportsEditMode ? targetDef.id : state.lastEditableSection,
    isWalkTestMode: !targetDef.supportsEditMode,
    isInspectorOpen: true,
  };
}

export function setStudioWalkTestMode(
  state: StudioWorkspaceState,
  enabled: boolean,
): StudioWorkspaceState {
  if (enabled) {
    return {
      ...state,
      isWalkTestMode: true,
    };
  }

  const activeDef = getStudioSectionDefinition(state.activeSection);
  if (activeDef.supportsEditMode) {
    return {
      ...state,
      isWalkTestMode: false,
    };
  }

  // When returning to Edit from a non-editable section (e.g. Avatar/Environment),
  // jump back to the last editable section so editing resumes immediately.
  return {
    ...state,
    activeSection: state.lastEditableSection,
    isWalkTestMode: false,
    isInspectorOpen: true,
  };
}

export function toggleStudioWalkTestMode(state: StudioWorkspaceState): StudioWorkspaceState {
  return setStudioWalkTestMode(state, !state.isWalkTestMode);
}

export function setStudioInspectorOpen(
  state: StudioWorkspaceState,
  isOpen: boolean,
): StudioWorkspaceState {
  return {
    ...state,
    isInspectorOpen: isOpen,
  };
}

export function toggleStudioInspector(state: StudioWorkspaceState): StudioWorkspaceState {
  return setStudioInspectorOpen(state, !state.isInspectorOpen);
}
