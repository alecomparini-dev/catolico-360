import { describe, expect, it } from 'vitest';
import {
  createInitialStudioWorkspaceState,
  resolveStudioInteractionMode,
  selectStudioSection,
  setStudioInspectorOpen,
  setStudioWalkTestMode,
  STUDIO_SECTIONS,
  toggleStudioInspector,
  toggleStudioWalkTestMode,
} from '@domain/value-objects/StudioWorkspace';

describe('StudioWorkspace', () => {
  it('starts on floor section in edit (mark) mode with inspector open', () => {
    const state = createInitialStudioWorkspaceState();

    expect(state.activeSection).toBe('floor');
    expect(state.lastEditableSection).toBe('floor');
    expect(state.isWalkTestMode).toBe(false);
    expect(state.isInspectorOpen).toBe(true);
    expect(resolveStudioInteractionMode(state)).toBe('mark');
  });

  it('automatically switches canvas interaction mode when selecting editable sections', () => {
    let state = createInitialStudioWorkspaceState();

    state = selectStudioSection(state, 'objects');
    expect(state.activeSection).toBe('objects');
    expect(state.lastEditableSection).toBe('objects');
    expect(state.isWalkTestMode).toBe(false);
    expect(resolveStudioInteractionMode(state)).toBe('occluder');

    state = selectStudioSection(state, 'reflections');
    expect(state.activeSection).toBe('reflections');
    expect(state.lastEditableSection).toBe('reflections');
    expect(state.isWalkTestMode).toBe(false);
    expect(resolveStudioInteractionMode(state)).toBe('mirror');

    state = selectStudioSection(state, 'floor');
    expect(resolveStudioInteractionMode(state)).toBe('mark');
  });

  it('activates walk test mode without leaving the current editable section', () => {
    let state = selectStudioSection(createInitialStudioWorkspaceState(), 'objects');
    state = setStudioWalkTestMode(state, true);

    expect(state.activeSection).toBe('objects');
    expect(state.isWalkTestMode).toBe(true);
    expect(resolveStudioInteractionMode(state)).toBe('walk');

    // Toggling back resumes editing the same section immediately
    state = toggleStudioWalkTestMode(state);
    expect(state.activeSection).toBe('objects');
    expect(state.isWalkTestMode).toBe(false);
    expect(resolveStudioInteractionMode(state)).toBe('occluder');
  });

  it('keeps walk mode in non-editable sections and returns to last editable section on edit', () => {
    let state = selectStudioSection(createInitialStudioWorkspaceState(), 'reflections');
    state = selectStudioSection(state, 'avatar');

    expect(state.activeSection).toBe('avatar');
    expect(state.lastEditableSection).toBe('reflections');
    expect(state.isWalkTestMode).toBe(true);
    expect(resolveStudioInteractionMode(state)).toBe('walk');

    // Clicking "Edit" from Avatar jumps straight back to Reflections
    state = setStudioWalkTestMode(state, false);
    expect(state.activeSection).toBe('reflections');
    expect(state.isWalkTestMode).toBe(false);
    expect(resolveStudioInteractionMode(state)).toBe('mirror');
  });

  it('reopens inspector when selecting a section while collapsed', () => {
    let state = createInitialStudioWorkspaceState();
    state = setStudioInspectorOpen(state, false);
    expect(state.isInspectorOpen).toBe(false);

    state = selectStudioSection(state, 'objects');
    expect(state.isInspectorOpen).toBe(true);

    state = toggleStudioInspector(state);
    expect(state.isInspectorOpen).toBe(false);
  });

  it('exposes all core studio sections with unique ids including interactions', () => {
    const ids = STUDIO_SECTIONS.map((section) => section.id);
    expect(ids).toEqual([
      'environment',
      'floor',
      'objects',
      'interactions',
      'reflections',
      'lighting',
      'avatar',
    ]);
    expect(new Set(ids).size).toBe(ids.length);

    let state = createInitialStudioWorkspaceState();
    state = selectStudioSection(state, 'interactions');
    expect(resolveStudioInteractionMode(state)).toBe('interaction');
  });
});
