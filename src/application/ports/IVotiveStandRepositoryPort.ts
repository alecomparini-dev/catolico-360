import type { VotiveStandState } from '@domain/entities/VotiveCandleStand';

export interface IVotiveStandRepositoryPort {
  loadStandState(environmentId: string, standId: string): VotiveStandState;
  saveStandState(environmentId: string, state: VotiveStandState): void;
  resetStandState(
    environmentId: string,
    standId: string,
    options?: { readonly seedCommunityCandles?: boolean },
  ): VotiveStandState;
}
