import {
  createEmptyCandleSlot,
  createInitialVotiveStandState,
  DAY_IN_MS,
  DEFAULT_VELARIO_COLUMNS,
  DEFAULT_VELARIO_ROWS,
  HOUR_IN_MS,
  isValidCandleDurationDays,
  LOCAL_DEVOTEE_OWNER_ID,
  MINUTE_IN_MS,
  type CandleDurationDays,
  type ComputedCandleMetrics,
  type VotiveCandleSlot,
  type VotiveCandleStatus,
  type VotiveStandState,
} from '@domain/entities/VotiveCandleStand';
import { InvalidVotiveCandleError } from '@domain/errors/DomainError';
import { clamp } from '@shared/math/geometry2d';
import { err, ok, type Result } from '@shared/types/Result';

export const MIN_TIME_SCALE = 1;
export const MAX_TIME_SCALE = 172_800; // Up to 2 days per second for rapid tests

export interface LightCandleCommand {
  readonly slotIndex: number;
  readonly durationDays: CandleDurationDays;
  readonly ownerId?: string | null;
  readonly ownerName?: string | null;
  readonly intention?: string | null;
}

export function computeCandleMetrics(
  slot: VotiveCandleSlot,
  virtualClockMs: number,
  localOwnerId: string = LOCAL_DEVOTEE_OWNER_ID,
): ComputedCandleMetrics {
  if (slot.status === 'unlit') {
    return {
      slotIndex: slot.slotIndex,
      row: slot.row,
      col: slot.col,
      status: 'unlit',
      isLit: false,
      isAvailable: true,
      isLocalOwner: false,
      durationDays: null,
      elapsedMs: 0,
      totalDurationMs: 0,
      remainingMs: 0,
      consumedRatio: 0,
      remainingRatio: 1,
      ownerId: null,
      ownerName: null,
      intention: null,
    };
  }

  if (slot.status === 'expired' || !slot.litAtMs || !slot.durationDays) {
    const totalMs = (slot.durationDays ?? 1) * DAY_IN_MS;
    return {
      slotIndex: slot.slotIndex,
      row: slot.row,
      col: slot.col,
      status: 'expired',
      isLit: false,
      isAvailable: true,
      isLocalOwner: slot.ownerId === localOwnerId,
      durationDays: slot.durationDays,
      elapsedMs: totalMs,
      totalDurationMs: totalMs,
      remainingMs: 0,
      consumedRatio: 1,
      remainingRatio: 0,
      ownerId: slot.ownerId,
      ownerName: slot.ownerName,
      intention: slot.intention,
    };
  }

  const totalDurationMs = slot.durationDays * DAY_IN_MS;
  const elapsedMs = clamp(virtualClockMs - slot.litAtMs, 0, totalDurationMs);
  const remainingMs = Math.max(0, totalDurationMs - elapsedMs);
  const consumedRatio = totalDurationMs > 0 ? clamp(elapsedMs / totalDurationMs, 0, 1) : 1;
  const remainingRatio = clamp(1 - consumedRatio, 0, 1);
  const hasExpired = remainingMs <= 0 || consumedRatio >= 1;

  return {
    slotIndex: slot.slotIndex,
    row: slot.row,
    col: slot.col,
    status: hasExpired ? 'expired' : 'lit',
    isLit: !hasExpired,
    isAvailable: hasExpired,
    isLocalOwner: slot.ownerId === localOwnerId,
    durationDays: slot.durationDays,
    elapsedMs,
    totalDurationMs,
    remainingMs,
    consumedRatio,
    remainingRatio,
    ownerId: slot.ownerId,
    ownerName: slot.ownerName,
    intention: slot.intention,
  };
}

export function computeAllCandleMetrics(
  state: VotiveStandState,
  localOwnerId: string = LOCAL_DEVOTEE_OWNER_ID,
): ComputedCandleMetrics[] {
  return state.candles.map((slot) =>
    computeCandleMetrics(slot, state.virtualClockMs, localOwnerId),
  );
}

export function findFirstAvailableCandleSlotIndex(state: VotiveStandState): number {
  const unlit = state.candles.find((c) => c.status === 'unlit');
  if (unlit) return unlit.slotIndex;

  const expired = state.candles.find((c) => c.status === 'expired');
  if (expired) return expired.slotIndex;

  return -1;
}

export function lightCandleInStand(
  state: VotiveStandState,
  command: LightCandleCommand,
): Result<VotiveStandState, InvalidVotiveCandleError> {
  if (!isValidCandleDurationDays(command.durationDays)) {
    return err(
      new InvalidVotiveCandleError(
        'Duração inválida para a vela. Escolha entre 1, 2, 3 ou 7 dias.',
      ),
    );
  }

  const idx = Math.floor(command.slotIndex);
  if (!Number.isFinite(idx) || idx < 0 || idx >= state.candles.length) {
    return err(new InvalidVotiveCandleError('Posição de vela inexistente neste velário.'));
  }

  const currentSlot = state.candles[idx];
  const currentMetrics = computeCandleMetrics(currentSlot, state.virtualClockMs);
  if (currentMetrics.isLit) {
    return err(
      new InvalidVotiveCandleError(
        'Esta vela já está acesa por uma intenção. Escolha um espaço livre ou já consumido.',
      ),
    );
  }

  const trimmedName = command.ownerName?.trim() || null;
  const trimmedIntention = command.intention?.trim() || null;
  const ownerId = command.ownerId?.trim() || LOCAL_DEVOTEE_OWNER_ID;

  const nextSlot: VotiveCandleSlot = {
    ...currentSlot,
    status: 'lit',
    litAtMs: state.virtualClockMs,
    durationDays: command.durationDays,
    ownerId,
    ownerName: trimmedName,
    intention: trimmedIntention,
  };

  const nextCandles = state.candles.map((slot, i) => (i === idx ? nextSlot : slot));
  return ok({
    ...state,
    candles: nextCandles,
  });
}

export interface AdvanceStandTimeOutput {
  readonly state: VotiveStandState;
  readonly newlyExpiredSlots: readonly number[];
  readonly hasActiveLitCandles: boolean;
}

export function advanceStandTimeByVirtualMs(
  state: VotiveStandState,
  deltaVirtualMs: number,
): AdvanceStandTimeOutput {
  const safeDelta = Number.isFinite(deltaVirtualMs) ? Math.max(0, deltaVirtualMs) : 0;
  const nextClockMs = state.virtualClockMs + safeDelta;
  const newlyExpiredSlots: number[] = [];
  let hasActiveLitCandles = false;
  let slotsMutated = false;

  const nextCandles = state.candles.map((slot) => {
    if (slot.status !== 'lit') {
      return slot;
    }

    if (!slot.litAtMs || !slot.durationDays) {
      slotsMutated = true;
      newlyExpiredSlots.push(slot.slotIndex);
      return {
        ...slot,
        status: 'expired' as const,
      };
    }

    const totalMs = slot.durationDays * DAY_IN_MS;
    if (nextClockMs - slot.litAtMs >= totalMs) {
      slotsMutated = true;
      newlyExpiredSlots.push(slot.slotIndex);
      return {
        ...slot,
        status: 'expired' as const,
      };
    }

    hasActiveLitCandles = true;
    return slot;
  });

  if (safeDelta === 0 && !slotsMutated) {
    return {
      state,
      newlyExpiredSlots,
      hasActiveLitCandles,
    };
  }

  return {
    state: {
      ...state,
      virtualClockMs: nextClockMs,
      candles: slotsMutated ? nextCandles : state.candles,
    },
    newlyExpiredSlots,
    hasActiveLitCandles,
  };
}

export function advanceStandTimeByRealDeltaSeconds(
  state: VotiveStandState,
  deltaRealSeconds: number,
): AdvanceStandTimeOutput {
  const safeSeconds = Number.isFinite(deltaRealSeconds) ? clamp(deltaRealSeconds, 0, 5) : 0;
  const deltaVirtualMs = safeSeconds * 1000 * clampTimeScale(state.timeScale);
  return advanceStandTimeByVirtualMs(state, deltaVirtualMs);
}

export function clampTimeScale(timeScale: unknown): number {
  if (typeof timeScale !== 'number' || !Number.isFinite(timeScale)) return 1;
  return clamp(Math.round(timeScale), MIN_TIME_SCALE, MAX_TIME_SCALE);
}

export function formatRemainingDurationPtBr(remainingMs: number, status: VotiveCandleStatus): string {
  if (status === 'unlit') return 'Disponível';
  if (status === 'expired' || remainingMs <= 0) return 'Consumida';

  const days = Math.floor(remainingMs / DAY_IN_MS);
  const hours = Math.floor((remainingMs % DAY_IN_MS) / HOUR_IN_MS);
  const minutes = Math.floor((remainingMs % HOUR_IN_MS) / MINUTE_IN_MS);

  if (days > 0) {
    return hours > 0 ? `${days}d ${hours}h` : `${days}d`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${Math.max(1, minutes)}m`;
}

export function normalizeVotiveStandState(
  raw: unknown,
  standId: string,
  fallbackClockMs: number = Date.now(),
): VotiveStandState {
  if (!raw || typeof raw !== 'object') {
    return createInitialVotiveStandState(standId, {
      initialClockMs: fallbackClockMs,
      seedCommunityCandles: true,
    });
  }

  const rec = raw as Record<string, unknown>;
  const rows =
    typeof rec.rows === 'number' && Number.isFinite(rec.rows)
      ? clamp(Math.floor(rec.rows), 1, 6)
      : DEFAULT_VELARIO_ROWS;
  const columns =
    typeof rec.columns === 'number' && Number.isFinite(rec.columns)
      ? clamp(Math.floor(rec.columns), 1, 14)
      : DEFAULT_VELARIO_COLUMNS;
  const total = rows * columns;

  const virtualClockMs =
    typeof rec.virtualClockMs === 'number' && Number.isFinite(rec.virtualClockMs)
      ? rec.virtualClockMs
      : fallbackClockMs;
  const timeScale = clampTimeScale(rec.timeScale);

  const rawCandles = Array.isArray(rec.candles) ? rec.candles : [];
  const candles: VotiveCandleSlot[] = [];

  for (let i = 0; i < total; i++) {
    const item = rawCandles[i] as Record<string, unknown> | undefined;
    if (!item || typeof item !== 'object') {
      candles.push(createEmptyCandleSlot(i, columns));
      continue;
    }

    const rawStatus = item.status;
    const status: VotiveCandleStatus =
      rawStatus === 'lit' || rawStatus === 'expired' ? rawStatus : 'unlit';
    const durationDays = isValidCandleDurationDays(item.durationDays) ? item.durationDays : null;
    const litAtMs =
      typeof item.litAtMs === 'number' && Number.isFinite(item.litAtMs) ? item.litAtMs : null;

    if (status === 'unlit' || !durationDays || litAtMs === null) {
      candles.push(createEmptyCandleSlot(i, columns));
      continue;
    }

    candles.push({
      slotIndex: i,
      row: Math.floor(i / columns),
      col: i % columns,
      status,
      litAtMs,
      durationDays,
      ownerId: typeof item.ownerId === 'string' ? item.ownerId : null,
      ownerName: typeof item.ownerName === 'string' ? item.ownerName : null,
      intention: typeof item.intention === 'string' ? item.intention : null,
    });
  }

  return advanceStandTimeByVirtualMs(
    {
      standId,
      rows,
      columns,
      virtualClockMs,
      timeScale,
      candles,
    },
    0,
  ).state;
}
