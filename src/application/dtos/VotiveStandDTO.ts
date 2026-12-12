import type {
  CandleDurationDays,
  VotiveCandleStatus,
  VotiveStandState,
} from '@domain/entities/VotiveCandleStand';
import {
  computeAllCandleMetrics,
  formatRemainingDurationPtBr,
} from '@domain/services/VotiveCandleLifecycleService';

export interface VotiveCandleViewDTO {
  readonly slotIndex: number;
  readonly row: number;
  readonly col: number;
  readonly displayNumber: number;
  readonly status: VotiveCandleStatus;
  readonly isLit: boolean;
  readonly isAvailable: boolean;
  readonly isLocalOwner: boolean;
  readonly durationDays: CandleDurationDays | null;
  readonly consumedRatio: number;
  readonly remainingRatio: number;
  readonly remainingMs: number;
  readonly remainingLabel: string;
  readonly ownerName: string | null;
  readonly intention: string | null;
}

export interface VotiveStandSnapshotDTO {
  readonly environmentId: string;
  readonly standId: string;
  readonly standName: string;
  readonly rows: number;
  readonly columns: number;
  readonly timeScale: number;
  readonly virtualClockMs: number;
  readonly litCount: number;
  readonly availableCount: number;
  readonly expiredCount: number;
  readonly localLitCount: number;
  readonly candles: readonly VotiveCandleViewDTO[];
}

export interface VotiveCandle3DClickEvent {
  readonly standId: string;
  readonly standName: string;
  readonly slotIndex: number;
}

export interface IVotiveStandRuntimePort {
  getEnvironmentId(): string;
  getStandName(standId: string): string;
  getStandSnapshot(standId: string): VotiveStandSnapshotDTO | null;
  subscribe(listener: (snapshot: VotiveStandSnapshotDTO) => void): () => void;
  onCandlePickedIn3D(listener: (event: VotiveCandle3DClickEvent) => void): () => void;
  setHighlightedCandleSlot(standId: string | null, slotIndex: number | null): void;
  syncStandState(standId: string, state: VotiveStandState): void;
}

export function buildVotiveStandSnapshotDTO(
  environmentId: string,
  standName: string,
  state: VotiveStandState,
): VotiveStandSnapshotDTO {
  const metrics = computeAllCandleMetrics(state);
  let litCount = 0;
  let availableCount = 0;
  let expiredCount = 0;
  let localLitCount = 0;

  const candles: VotiveCandleViewDTO[] = metrics.map((m) => {
    if (m.isLit) {
      litCount += 1;
      if (m.isLocalOwner) localLitCount += 1;
    }
    if (m.isAvailable) availableCount += 1;
    if (m.status === 'expired') expiredCount += 1;

    return {
      slotIndex: m.slotIndex,
      row: m.row,
      col: m.col,
      displayNumber: m.slotIndex + 1,
      status: m.status,
      isLit: m.isLit,
      isAvailable: m.isAvailable,
      isLocalOwner: m.isLocalOwner,
      durationDays: m.durationDays,
      consumedRatio: m.consumedRatio,
      remainingRatio: m.remainingRatio,
      remainingMs: m.remainingMs,
      remainingLabel: formatRemainingDurationPtBr(m.remainingMs, m.status),
      ownerName: m.ownerName,
      intention: m.intention,
    };
  });

  return {
    environmentId,
    standId: state.standId,
    standName,
    rows: state.rows,
    columns: state.columns,
    timeScale: state.timeScale,
    virtualClockMs: state.virtualClockMs,
    litCount,
    availableCount,
    expiredCount,
    localLitCount,
    candles,
  };
}
