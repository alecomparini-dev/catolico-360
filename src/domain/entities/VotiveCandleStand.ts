export const ALLOWED_CANDLE_DURATIONS_DAYS = [1, 2, 3, 7] as const;

export type CandleDurationDays = (typeof ALLOWED_CANDLE_DURATIONS_DAYS)[number];

export type VotiveCandleStatus = 'unlit' | 'lit' | 'expired';

export const DEFAULT_VELARIO_ROWS = 3;
export const DEFAULT_VELARIO_COLUMNS = 8;
export const DEFAULT_VELARIO_TOTAL_CANDLES = DEFAULT_VELARIO_ROWS * DEFAULT_VELARIO_COLUMNS;

export const DAY_IN_MS = 24 * 60 * 60 * 1000;
export const HOUR_IN_MS = 60 * 60 * 1000;
export const MINUTE_IN_MS = 60 * 1000;

export const LOCAL_DEVOTEE_OWNER_ID = 'local-devotee';

/**
 * Simulation time scales supported by the Velário Digital lifecycle:
 * - 1: Real-time (1 day = 24 real hours)
 * - 4320: Medium simulation (1 day = 20 real seconds)
 * - 17280: Fast simulation (1 day = 5 real seconds)
 * - 43200: Turbo simulation (1 day = 2 real seconds)
 */
export const VELARIO_SIMULATION_PRESETS = [
  { id: 'realtime', label: 'Tempo Real', timeScale: 1 },
  { id: 'sim-20s', label: '1 dia = 20s', timeScale: 4320 },
  { id: 'sim-5s', label: '1 dia = 5s', timeScale: 17280 },
  { id: 'sim-2s', label: '1 dia = 2s', timeScale: 43200 },
] as const;

export interface VotiveCandleSlot {
  readonly slotIndex: number;
  readonly row: number;
  readonly col: number;
  readonly status: VotiveCandleStatus;
  readonly litAtMs: number | null;
  readonly durationDays: CandleDurationDays | null;
  readonly ownerId: string | null;
  readonly ownerName: string | null;
  readonly intention: string | null;
}

export interface VotiveStandState {
  readonly standId: string;
  readonly rows: number;
  readonly columns: number;
  readonly virtualClockMs: number;
  readonly timeScale: number;
  readonly candles: readonly VotiveCandleSlot[];
}

export interface ComputedCandleMetrics {
  readonly slotIndex: number;
  readonly row: number;
  readonly col: number;
  readonly status: VotiveCandleStatus;
  readonly isLit: boolean;
  readonly isAvailable: boolean;
  readonly isLocalOwner: boolean;
  readonly durationDays: CandleDurationDays | null;
  readonly elapsedMs: number;
  readonly totalDurationMs: number;
  readonly remainingMs: number;
  /** 0.0 (brand new) -> 1.0 (completely consumed) */
  readonly consumedRatio: number;
  /** 1.0 (full wax height) -> 0.0 (completely burned down) */
  readonly remainingRatio: number;
  readonly ownerId: string | null;
  readonly ownerName: string | null;
  readonly intention: string | null;
}

export function isValidCandleDurationDays(value: unknown): value is CandleDurationDays {
  return (
    typeof value === 'number' &&
    (ALLOWED_CANDLE_DURATIONS_DAYS as readonly number[]).includes(value)
  );
}

export function createEmptyCandleSlot(
  slotIndex: number,
  columns: number = DEFAULT_VELARIO_COLUMNS,
): VotiveCandleSlot {
  const safeCols = Math.max(1, Math.floor(columns));
  return {
    slotIndex,
    row: Math.floor(slotIndex / safeCols),
    col: slotIndex % safeCols,
    status: 'unlit',
    litAtMs: null,
    durationDays: null,
    ownerId: null,
    ownerName: null,
    intention: null,
  };
}

export function createInitialVotiveStandState(
  standId: string,
  options?: {
    readonly rows?: number;
    readonly columns?: number;
    readonly initialClockMs?: number;
    readonly seedCommunityCandles?: boolean;
  },
): VotiveStandState {
  const rows = Math.max(1, Math.min(6, Math.floor(options?.rows ?? DEFAULT_VELARIO_ROWS)));
  const columns = Math.max(1, Math.min(14, Math.floor(options?.columns ?? DEFAULT_VELARIO_COLUMNS)));
  const total = rows * columns;
  const clockMs = options?.initialClockMs ?? Date.now();

  const candles: VotiveCandleSlot[] = [];
  for (let i = 0; i < total; i++) {
    candles.push(createEmptyCandleSlot(i, columns));
  }

  // Optional community seed representing faithful candles already burning at different stages
  if (options?.seedCommunityCandles && total >= 12) {
    const communitySeeds: ReadonlyArray<{
      readonly index: number;
      readonly durationDays: CandleDurationDays;
      readonly elapsedRatio: number;
      readonly ownerId: string;
      readonly ownerName: string;
      readonly intention: string;
    }> = [
      {
        index: 1,
        durationDays: 7,
        elapsedRatio: 0.18,
        ownerId: 'devotee-maria',
        ownerName: 'Maria A.',
        intention: 'Pela saúde da família',
      },
      {
        index: 4,
        durationDays: 3,
        elapsedRatio: 0.42,
        ownerId: 'devotee-joao',
        ownerName: 'João P.',
        intention: 'Ação de graças',
      },
      {
        index: 9,
        durationDays: 2,
        elapsedRatio: 0.65,
        ownerId: 'devotee-ana',
        ownerName: 'Ana C.',
        intention: 'Paz nas famílias',
      },
      {
        index: 13,
        durationDays: 7,
        elapsedRatio: 0.31,
        ownerId: 'devotee-jose',
        ownerName: 'José R.',
        intention: 'Pelos enfermos da paróquia',
      },
      {
        index: 18,
        durationDays: 1,
        elapsedRatio: 0.55,
        ownerId: 'devotee-helena',
        ownerName: 'Helena S.',
        intention: 'Em memória dos entes queridos',
      },
      {
        index: 21 % total,
        durationDays: 3,
        elapsedRatio: 0.12,
        ownerId: 'devotee-lucas',
        ownerName: 'Lucas M.',
        intention: 'Vocação e discernimento',
      },
    ];

    for (const seed of communitySeeds) {
      if (seed.index >= 0 && seed.index < candles.length) {
        const totalDurationMs = seed.durationDays * DAY_IN_MS;
        const litAtMs = Math.round(clockMs - totalDurationMs * seed.elapsedRatio);
        candles[seed.index] = {
          ...candles[seed.index],
          status: 'lit',
          litAtMs,
          durationDays: seed.durationDays,
          ownerId: seed.ownerId,
          ownerName: seed.ownerName,
          intention: seed.intention,
        };
      }
    }
  }

  return {
    standId,
    rows,
    columns,
    virtualClockMs: clockMs,
    timeScale: 1,
    candles,
  };
}
