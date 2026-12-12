import type { IVotiveStandRepositoryPort } from '@application/ports/IVotiveStandRepositoryPort';
import type { VotiveStandState } from '@domain/entities/VotiveCandleStand';
import { clampTimeScale } from '@domain/services/VotiveCandleLifecycleService';

export class SetVotiveSimulationSpeedUseCase {
  constructor(private readonly repository: IVotiveStandRepositoryPort) {}

  execute(environmentId: string, standId: string, timeScale: number): VotiveStandState {
    const current = this.repository.loadStandState(environmentId, standId);
    const nextState: VotiveStandState = {
      ...current,
      timeScale: clampTimeScale(timeScale),
    };
    this.repository.saveStandState(environmentId, nextState);
    return nextState;
  }
}
