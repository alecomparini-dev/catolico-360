import { describe, expect, it } from 'vitest';
import { DEFAULT_VELARIO_BOX_DIMENSIONS } from '@domain/entities/InteractiveObject';
import {
  createInitialVotiveStandState,
  DAY_IN_MS,
  HOUR_IN_MS,
  LOCAL_DEVOTEE_OWNER_ID,
} from '@domain/entities/VotiveCandleStand';
import { createVelarioSceneObject } from '@domain/services/SceneObjectEditorService';
import {
  advanceStandTimeByRealDeltaSeconds,
  advanceStandTimeByVirtualMs,
  computeAllCandleMetrics,
  computeCandleMetrics,
  findFirstAvailableCandleSlotIndex,
  formatRemainingDurationPtBr,
  lightCandleInStand,
  normalizeVotiveStandState,
} from '@domain/services/VotiveCandleLifecycleService';

describe('VotiveCandleLifecycleService', () => {
  const BASE_CLOCK = 1_700_000_000_000;

  it('creates a 24-candle stand (3x8) with all unlit slots when seedCommunityCandles is false', () => {
    const state = createInitialVotiveStandState('velario-1', {
      initialClockMs: BASE_CLOCK,
      seedCommunityCandles: false,
    });

    expect(state.rows).toBe(3);
    expect(state.columns).toBe(8);
    expect(state.candles).toHaveLength(24);
    expect(state.candles.every((c) => c.status === 'unlit')).toBe(true);
    expect(findFirstAvailableCandleSlotIndex(state)).toBe(0);
  });

  it('seeds community devotee candles at varied consumption stages when requested', () => {
    const state = createInitialVotiveStandState('velario-paroquia', {
      initialClockMs: BASE_CLOCK,
      seedCommunityCandles: true,
    });

    const metrics = computeAllCandleMetrics(state);
    const lit = metrics.filter((m) => m.isLit);
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.every((m) => m.remainingRatio > 0 && m.remainingRatio < 1)).toBe(true);
  });

  it('consumes 1, 2, 3, and 7-day candles proportionally until each expires cleanly', () => {
    let state = createInitialVotiveStandState('velario-sim', {
      initialClockMs: BASE_CLOCK,
      seedCommunityCandles: false,
    });

    // Light 4 candles side by side for 1, 2, 3, and 7 days
    for (const [slotIndex, durationDays] of [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 7],
    ] as const) {
      const res = lightCandleInStand(state, {
        slotIndex,
        durationDays,
        ownerId: LOCAL_DEVOTEE_OWNER_ID,
        ownerName: 'Fiel Teste',
        intention: `Vela de ${durationDays}d`,
      });
      expect(res.ok).toBe(true);
      if (res.ok) state = res.value;
    }

    // Advance +1 day: 1-day candle finishes (expired), others partially consumed
    const afterDay1 = advanceStandTimeByVirtualMs(state, 1 * DAY_IN_MS);
    state = afterDay1.state;
    expect(afterDay1.newlyExpiredSlots).toEqual([0]);

    const mDay1 = computeAllCandleMetrics(state);
    expect(mDay1[0].status).toBe('expired');
    expect(mDay1[0].isLit).toBe(false);
    expect(mDay1[0].remainingRatio).toBe(0);
    expect(mDay1[1].remainingRatio).toBeCloseTo(0.5, 5);
    expect(mDay1[2].remainingRatio).toBeCloseTo(2 / 3, 5);
    expect(mDay1[3].remainingRatio).toBeCloseTo(6 / 7, 5);

    // Advance +1 more day (total 2 days): 2-day candle finishes
    const afterDay2 = advanceStandTimeByVirtualMs(state, 1 * DAY_IN_MS);
    state = afterDay2.state;
    expect(afterDay2.newlyExpiredSlots).toEqual([1]);
    expect(computeCandleMetrics(state.candles[1], state.virtualClockMs).status).toBe('expired');

    // Advance +1 more day (total 3 days): 3-day candle finishes, 7-day has 4/7 left
    const afterDay3 = advanceStandTimeByVirtualMs(state, 1 * DAY_IN_MS);
    state = afterDay3.state;
    expect(afterDay3.newlyExpiredSlots).toEqual([2]);
    expect(computeCandleMetrics(state.candles[3], state.virtualClockMs).remainingRatio).toBeCloseTo(
      4 / 7,
      5,
    );

    // Advance +4 more days (total 7 days): 7-day candle finishes completely
    const afterDay7 = advanceStandTimeByVirtualMs(state, 4 * DAY_IN_MS);
    state = afterDay7.state;
    expect(afterDay7.newlyExpiredSlots).toEqual([3]);
    expect(afterDay7.hasActiveLitCandles).toBe(false);
    expect(computeCandleMetrics(state.candles[3], state.virtualClockMs).status).toBe('expired');

    // Expired slot can be re-lit with a brand-new candle
    const relight = lightCandleInStand(state, {
      slotIndex: 0,
      durationDays: 3,
      intention: 'Nova intenção',
    });
    expect(relight.ok).toBe(true);
    if (relight.ok) {
      const freshMetrics = computeCandleMetrics(
        relight.value.candles[0],
        relight.value.virtualClockMs,
      );
      expect(freshMetrics.isLit).toBe(true);
      expect(freshMetrics.remainingRatio).toBe(1);
    }
  });

  it('rejects lighting an already lit candle or an invalid duration', () => {
    const base = createInitialVotiveStandState('velario-err', {
      initialClockMs: BASE_CLOCK,
      seedCommunityCandles: false,
    });
    const first = lightCandleInStand(base, { slotIndex: 2, durationDays: 7 });
    expect(first.ok).toBe(true);
    if (!first.ok) return;

    const duplicate = lightCandleInStand(first.value, { slotIndex: 2, durationDays: 1 });
    expect(duplicate.ok).toBe(false);

    const invalidDuration = lightCandleInStand(first.value, {
      slotIndex: 3,
      durationDays: 5 as unknown as 1,
    });
    expect(invalidDuration.ok).toBe(false);
  });

  it('accelerates consumption using timeScale and formats remaining labels in pt-BR', () => {
    let state = createInitialVotiveStandState('velario-speed', {
      initialClockMs: BASE_CLOCK,
      seedCommunityCandles: false,
    });
    state = { ...state, timeScale: 43_200 }; // 1 day = 2 real seconds

    const lit = lightCandleInStand(state, { slotIndex: 0, durationDays: 1 });
    expect(lit.ok).toBe(true);
    if (!lit.ok) return;

    // 1 real second at 43200x = 12 virtual hours (50% of 1-day candle)
    const halfStep = advanceStandTimeByRealDeltaSeconds(lit.value, 1.0);
    const m = computeCandleMetrics(halfStep.state.candles[0], halfStep.state.virtualClockMs);
    expect(m.remainingRatio).toBeCloseTo(0.5, 4);
    expect(formatRemainingDurationPtBr(m.remainingMs, m.status)).toBe('12h');
    expect(formatRemainingDurationPtBr(2 * DAY_IN_MS + 5 * HOUR_IN_MS, 'lit')).toBe('2d 5h');
    expect(formatRemainingDurationPtBr(0, 'expired')).toBe('Consumida');
    expect(formatRemainingDurationPtBr(0, 'unlit')).toBe('Disponível');
  });

  it('normalizes persisted stand state and creates canonical 3D Velário scene objects', () => {
    const normalized = normalizeVotiveStandState(
      { rows: 3, columns: 8, timeScale: 9999999, candles: [{ status: 'invalid' }] },
      'velario-norm',
      BASE_CLOCK,
    );
    expect(normalized.candles).toHaveLength(24);
    expect(normalized.candles[0].status).toBe('unlit');

    const obj = createVelarioSceneObject([], { x: 0, y: -150, z: -220 });
    expect(obj.name).toBe('Velário Digital');
    expect(obj.collide).toBe(true);
    expect(obj.occlude).toBe(false);
    expect(obj.geometry.kind).toBe('box');
    if (obj.geometry.kind === 'box') {
      expect(obj.geometry.width).toBe(DEFAULT_VELARIO_BOX_DIMENSIONS.width);
      expect(obj.geometry.height).toBe(DEFAULT_VELARIO_BOX_DIMENSIONS.height);
      expect(obj.geometry.depth).toBe(DEFAULT_VELARIO_BOX_DIMENSIONS.depth);
    }
  });
});
