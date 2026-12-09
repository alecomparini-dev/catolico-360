import { describe, expect, it } from 'vitest';
import { ResolveAppSessionConfigUseCase } from '@application/use-cases/app/ResolveAppSessionConfigUseCase';

describe('ResolveAppSessionConfigUseCase', () => {
  const useCase = new ResolveAppSessionConfigUseCase();

  it('prioritizes explicit viewer mode over pathname', () => {
    const config = useCase.execute({
      explicitMode: 'viewer',
      pathname: '/studio.html',
    });

    expect(config.mode).toBe('viewer');
    expect(config.isViewer).toBe(true);
    expect(config.isStudio).toBe(false);
    expect(config.visualization.showStudioMenu).toBe(false);
    expect(config.visualization.showFloorFill).toBe(false);
    expect(config.visualization.showFloorEdges).toBe(false);
    expect(config.visualization.showWalkPath).toBe(false);
    expect(config.visualization.initialInteractionMode).toBe('walk');
  });

  it('prioritizes explicit studio mode over pathname', () => {
    const config = useCase.execute({
      explicitMode: 'studio',
      pathname: '/',
    });

    expect(config.mode).toBe('studio');
    expect(config.isStudio).toBe(true);
    expect(config.isViewer).toBe(false);
    expect(config.visualization.showStudioMenu).toBe(true);
    expect(config.visualization.showFloorFill).toBe(true);
    expect(config.visualization.showFloorEdges).toBe(true);
    expect(config.visualization.showWalkPath).toBe(true);
  });

  it('falls back to pathname detection when explicitMode is omitted', () => {
    const studioConfig = useCase.execute({ pathname: '/studio.html' });
    const viewerConfig = useCase.execute({ pathname: '/' });

    expect(studioConfig.mode).toBe('studio');
    expect(viewerConfig.mode).toBe('viewer');
  });
});
