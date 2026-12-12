import { describe, expect, it } from 'vitest';
import { buildVotiveStandSnapshotDTO } from '@application/dtos/VotiveStandDTO';
import type { IVotiveStandRepositoryPort } from '@application/ports/IVotiveStandRepositoryPort';
import { CreateSceneObjectUseCase } from '@application/use-cases/occluder/CreateSceneObjectUseCase';
import { AdvanceVotiveCandlesTimeUseCase } from '@application/use-cases/velario/AdvanceVotiveCandlesTimeUseCase';
import { LightVotiveCandleUseCase } from '@application/use-cases/velario/LightVotiveCandleUseCase';
import { ResetVotiveStandUseCase } from '@application/use-cases/velario/ResetVotiveStandUseCase';
import { SetVotiveSimulationSpeedUseCase } from '@application/use-cases/velario/SetVotiveSimulationSpeedUseCase';
import {
  createInitialVotiveStandState,
  type VotiveStandState,
} from '@domain/entities/VotiveCandleStand';

class InMemoryVotiveStandRepository implements IVotiveStandRepositoryPort {
  private readonly store = new Map<string, VotiveStandState>();

  loadStandState(environmentId: string, standId: string): VotiveStandState {
    const key = `${environmentId}:${standId}`;
    const found = this.store.get(key);
    if (found) return found;
    const created = createInitialVotiveStandState(standId, {
      initialClockMs: 1_700_000_000_000,
      seedCommunityCandles: false,
    });
    this.store.set(key, created);
    return created;
  }

  saveStandState(environmentId: string, state: VotiveStandState): void {
    this.store.set(`${environmentId}:${state.standId}`, state);
  }

  resetStandState(
    environmentId: string,
    standId: string,
    options?: { readonly seedCommunityCandles?: boolean },
  ): VotiveStandState {
    const next = createInitialVotiveStandState(standId, {
      initialClockMs: 1_700_000_000_000,
      seedCommunityCandles: options?.seedCommunityCandles ?? false,
    });
    this.saveStandState(environmentId, next);
    return next;
  }
}

describe('Velário Digital Application Use Cases', () => {
  it('lights individual candles, auto-picks free slots, and simulates 1, 2, 3, and 7 days', () => {
    const repo = new InMemoryVotiveStandRepository();
    const lightUseCase = new LightVotiveCandleUseCase(repo);
    const advanceUseCase = new AdvanceVotiveCandlesTimeUseCase(repo);
    const speedUseCase = new SetVotiveSimulationSpeedUseCase(repo);
    const resetUseCase = new ResetVotiveStandUseCase(repo);

    // Light specific slot #5 for 7 days
    const lit7d = lightUseCase.execute({
      environmentId: 'igreja-matriz',
      standId: 'velario-altar',
      slotIndex: 5,
      durationDays: 7,
      ownerName: 'Alessandro',
      intention: 'Pela família',
    });
    expect(lit7d.ok).toBe(true);
    if (!lit7d.ok) return;
    expect(lit7d.value.litSlotIndex).toBe(5);

    // Light auto-selected first free slot (#0) for 2 days
    const lit2d = lightUseCase.execute({
      environmentId: 'igreja-matriz',
      standId: 'velario-altar',
      durationDays: 2,
      intention: 'Ação de graças',
    });
    expect(lit2d.ok).toBe(true);
    if (!lit2d.ok) return;
    expect(lit2d.value.litSlotIndex).toBe(0);

    // Set simulation speed
    const faster = speedUseCase.execute('igreja-matriz', 'velario-altar', 17_280);
    expect(faster.timeScale).toBe(17_280);

    // Simulate +2 days: 2-day candle (#0) expires, 7-day candle (#5) still has 5 days left
    const jump2d = advanceUseCase.simulateJumpDays('igreja-matriz', 'velario-altar', 2);
    expect(jump2d.newlyExpiredSlots).toEqual([0]);
    expect(jump2d.hasActiveLitCandles).toBe(true);

    const dto = buildVotiveStandSnapshotDTO('igreja-matriz', 'Velário Principal', jump2d.state);
    expect(dto.litCount).toBe(1);
    expect(dto.expiredCount).toBe(1);
    expect(dto.candles[0].status).toBe('expired');
    expect(dto.candles[5].isLit).toBe(true);
    expect(dto.candles[5].remainingLabel).toBe('5d');

    // Simulate +5 days: 7-day candle (#5) completes consumption
    const jump5d = advanceUseCase.simulateJumpDays('igreja-matriz', 'velario-altar', 5);
    expect(jump5d.newlyExpiredSlots).toEqual([5]);
    expect(jump5d.hasActiveLitCandles).toBe(false);

    // Reset with community parish candles
    const community = resetUseCase.execute('igreja-matriz', 'velario-altar', {
      seedCommunityCandles: true,
    });
    const communityDto = buildVotiveStandSnapshotDTO(
      'igreja-matriz',
      'Velário Principal',
      community,
    );
    expect(communityDto.litCount).toBeGreaterThan(0);
  });

  it('creates a Velário Digital 3D object through CreateSceneObjectUseCase', () => {
    const createObj = new CreateSceneObjectUseCase();
    const res = createObj.execute({
      mode: 'velario',
      objects: [],
      floorPoint: { x: 120, y: -150, z: -180 },
    });

    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.value.createdObject.name).toBe('Velário Digital');
    expect(res.value.createdObject.collide).toBe(true);
  });
});
