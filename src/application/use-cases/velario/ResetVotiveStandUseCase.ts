import type { IVotiveStandRepositoryPort } from '@application/ports/IVotiveStandRepositoryPort';
import type { VotiveStandState } from '@domain/entities/VotiveCandleStand';

export class ResetVotiveStandUseCase {
  constructor(private readonly repository: IVotiveStandRepositoryPort) {}

  execute(
    environmentId: string,
    standId: string,
    options?: { readonly seedCommunityCandles?: boolean },
  ): VotiveStandState {
    return this.repository.resetStandState(environmentId, standId, options);
  }
}
