import { describe, expect, it } from 'vitest';
import { AppMode } from '@domain/value-objects/AppMode';

describe('AppMode', () => {
  it('resolves viewer mode for root and non-studio pathnames', () => {
    expect(AppMode.fromPathname('/').type).toBe('viewer');
    expect(AppMode.fromPathname('/index.html').type).toBe('viewer');
    expect(AppMode.fromPathname('/ambiente/sala').type).toBe('viewer');
  });

  it('resolves studio mode for /studio, /studio.html and /studio/:envId pathnames', () => {
    expect(AppMode.fromPathname('/studio').type).toBe('studio');
    expect(AppMode.fromPathname('/studio.html').type).toBe('studio');
    expect(AppMode.fromPathname('/STUDIO.HTML/').type).toBe('studio');
    expect(AppMode.fromPathname('/studio/entrada').type).toBe('studio');
    expect(AppMode.fromPathname('/studio/capela-lateral/').type).toBe('studio');
  });

  it('disables studio menu, yellow floor fill and triangle edges in viewer mode', () => {
    const policy = AppMode.VIEWER.visualizationPolicy;

    expect(AppMode.VIEWER.isViewer).toBe(true);
    expect(AppMode.VIEWER.isStudio).toBe(false);
    expect(policy.showStudioMenu).toBe(false);
    expect(policy.showInfoBanner).toBe(false);
    expect(policy.showFloorFill).toBe(false);
    expect(policy.showFloorEdges).toBe(false);
    expect(policy.showWalkPath).toBe(false);
    expect(policy.showMirrorOutline).toBe(false);
    expect(policy.showOccluderPreview).toBe(false);
    expect(policy.initialInteractionMode).toBe('walk');
    expect(policy.allowModeSwitching).toBe(false);
  });

  it('enables studio menu, floor fill and triangle edges in studio mode', () => {
    const policy = AppMode.STUDIO.visualizationPolicy;

    expect(AppMode.STUDIO.isStudio).toBe(true);
    expect(AppMode.STUDIO.isViewer).toBe(false);
    expect(policy.showStudioMenu).toBe(true);
    expect(policy.showInfoBanner).toBe(false);
    expect(policy.showFloorFill).toBe(true);
    expect(policy.showFloorEdges).toBe(true);
    expect(policy.showWalkPath).toBe(true);
    expect(policy.initialInteractionMode).toBe('mark');
    expect(policy.allowModeSwitching).toBe(true);
  });
});
