import { describe, expect, it } from 'vitest';
import {
  buildCatholicVelarioInstance,
  computeVelarioScaleFactors,
  updateCandleVisualSlot,
} from '@infrastructure/three/velario/VelarioMeshBuilder';

describe('VelarioMeshBuilder', () => {
  it('builds a 3D Catholic Velário with 24 addressable candle slots, warm lights, and acrylic hood', () => {
    const instance = buildCatholicVelarioInstance('velario-test');

    expect(instance.candles).toHaveLength(24);
    expect(instance.candleHitMeshes).toHaveLength(24);
    expect(instance.root.children).toContain(instance.scaleContainer);
    expect(instance.scaleContainer.getObjectByName('VelarioAcrylicHood')).toBeDefined();

    // Update candle #0 from 100% lit -> 40% consumed -> expired
    const candle0 = instance.candles[0];

    updateCandleVisualSlot(candle0, {
      status: 'lit',
      remainingRatio: 1.0,
      elapsedTimeSec: 1.2,
      isHighlighted: true,
    });
    const fullHeightY = candle0.waxCrownGroup.position.y;
    expect(candle0.flameCoreMesh.visible).toBe(true);
    expect(candle0.glowSprite.visible).toBe(true);
    expect(candle0.selectionRing.visible).toBe(true);

    updateCandleVisualSlot(candle0, {
      status: 'lit',
      remainingRatio: 0.4,
      elapsedTimeSec: 2.5,
      isHighlighted: false,
    });
    const partialHeightY = candle0.waxCrownGroup.position.y;
    expect(partialHeightY).toBeLessThan(fullHeightY);
    expect(candle0.waxStemGroup.scale.y).toBeLessThan(1.0);

    updateCandleVisualSlot(candle0, {
      status: 'expired',
      remainingRatio: 0,
      elapsedTimeSec: 5.0,
      isHighlighted: false,
    });
    expect(candle0.waxCrownGroup.position.y).toBeLessThan(partialHeightY);
    expect(candle0.flameCoreMesh.visible).toBe(false);
    expect(candle0.glowSprite.visible).toBe(false);

    const scale = computeVelarioScaleFactors(176, 244, 112);
    expect(scale.x).toBeCloseTo(2, 4);
    expect(scale.y).toBeCloseTo(2, 4);
    expect(scale.z).toBeCloseTo(2, 4);

    instance.dispose();
  });
});
