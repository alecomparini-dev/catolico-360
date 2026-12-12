import type { IVotiveStandRepositoryPort } from '@application/ports/IVotiveStandRepositoryPort';
import { DAY_IN_MS, HOUR_IN_MS, type VotiveStandState } from '@domain/entities/VotiveCandleStand';
import {
  advanceStandTimeByRealDeltaSeconds,
  advanceStandTimeByVirtualMs,
  type AdvanceStandTimeOutput,
} from '@domain/services/VotiveCandleLifecycleService';

export class AdvanceVotiveCandlesTimeUseCase {
  constructor(private readonly repository: IVotiveStandRepositoryPort) {}

  advanceByFrameDelta(
    environmentId: string,
    state: VotiveStandState,
    deltaRealSeconds: number,
    persistOnExpire = true,
  ): AdvanceStandTimeOutput {
    const output = advanceStandTimeByRealDeltaSeconds(state, deltaRealSeconds);
    if (persistOnExpire && output.newlyExpiredSlots.length > 0) {
      this.repository.saveStandState(environmentId, output.state);
    }
    return output;
  }

  simulateJumpDays(
    environmentId: string,
    standId: string,
    daysToAdvance: number,
  ): AdvanceStandTimeOutput {
    const safeDays = Number.isFinite(daysToAdvance) ? Math.max(0, daysToAdvance) : 0;
    const current = this.repository.loadStandState(environmentId, standId);
    const output = advanceStandTimeByVirtualMs(current, safeDays * DAY_IN_MS);
    this.repository.saveStandState(environmentId, output.state);
    return output;
  }

  simulateJumpHours(
    environmentId: string,
    standId: string,
    hoursToAdvance: number,
  ): AdvanceStandTimeOutput {
    const safeHours = Number.isFinite(hoursToAdvance) ? Math.max(0, hoursToAdvance) : 0;
    const current = this.repository.loadStandState(environmentId, standId);
    const output = advanceStandTimeByVirtualMs(current, safeHours * HOUR_IN_MS);
    this.repository.saveStandState(environmentId, output.state);
    return output;
  }
}
