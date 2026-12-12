import type { IVotiveStandRepositoryPort } from '@application/ports/IVotiveStandRepositoryPort';
import type {
  CandleDurationDays,
  VotiveStandState,
} from '@domain/entities/VotiveCandleStand';
import { InvalidVotiveCandleError } from '@domain/errors/DomainError';
import {
  findFirstAvailableCandleSlotIndex,
  lightCandleInStand,
} from '@domain/services/VotiveCandleLifecycleService';
import { err, ok, type Result } from '@shared/types/Result';

export interface LightVotiveCandleInput {
  readonly environmentId: string;
  readonly standId: string;
  /** Optional explicit slotIndex; if omitted or null, selects first available slot */
  readonly slotIndex?: number | null;
  readonly durationDays: CandleDurationDays;
  readonly ownerId?: string | null;
  readonly ownerName?: string | null;
  readonly intention?: string | null;
}

export interface LightVotiveCandleOutput {
  readonly state: VotiveStandState;
  readonly litSlotIndex: number;
}

export class LightVotiveCandleUseCase {
  constructor(private readonly repository: IVotiveStandRepositoryPort) {}

  execute(
    input: LightVotiveCandleInput,
  ): Result<LightVotiveCandleOutput, InvalidVotiveCandleError> {
    const currentState = this.repository.loadStandState(input.environmentId, input.standId);

    const targetSlot =
      typeof input.slotIndex === 'number' && Number.isFinite(input.slotIndex)
        ? Math.floor(input.slotIndex)
        : findFirstAvailableCandleSlotIndex(currentState);

    if (targetSlot < 0) {
      return err(
        new InvalidVotiveCandleError(
          'Todas as velas deste velário estão acesas no momento. Aguarde ou simule o consumo.',
        ),
      );
    }

    const result = lightCandleInStand(currentState, {
      slotIndex: targetSlot,
      durationDays: input.durationDays,
      ownerId: input.ownerId,
      ownerName: input.ownerName,
      intention: input.intention,
    });

    if (!result.ok) {
      return result;
    }

    this.repository.saveStandState(input.environmentId, result.value);
    return ok({
      state: result.value,
      litSlotIndex: targetSlot,
    });
  }
}
