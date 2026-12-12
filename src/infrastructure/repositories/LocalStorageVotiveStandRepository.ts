import type { IVotiveStandRepositoryPort } from '@application/ports/IVotiveStandRepositoryPort';
import {
  createInitialVotiveStandState,
  type VotiveStandState,
} from '@domain/entities/VotiveCandleStand';
import { normalizeVotiveStandState } from '@domain/services/VotiveCandleLifecycleService';

const STORAGE_KEY_PREFIX = 'catolico360:velario:v1';

function buildStorageKey(environmentId: string, standId: string): string {
  const safeEnv = environmentId.trim() || 'default';
  const safeStand = standId.trim() || 'velario-1';
  return `${STORAGE_KEY_PREFIX}:${safeEnv}:${safeStand}`;
}

export class LocalStorageVotiveStandRepository implements IVotiveStandRepositoryPort {
  private readonly memoryCache = new Map<string, VotiveStandState>();

  loadStandState(environmentId: string, standId: string): VotiveStandState {
    const key = buildStorageKey(environmentId, standId);
    const inMemory = this.memoryCache.get(key);
    if (inMemory) {
      return inMemory;
    }

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const rawJson = window.localStorage.getItem(key);
        if (rawJson) {
          const parsed: unknown = JSON.parse(rawJson);
          const normalized = normalizeVotiveStandState(parsed, standId);
          this.memoryCache.set(key, normalized);
          return normalized;
        }
      } catch {
        // Fallback cleanly to fresh initial state if storage is unavailable or malformed
      }
    }

    const initial = createInitialVotiveStandState(standId, {
      seedCommunityCandles: true,
    });
    this.saveStandState(environmentId, initial);
    return initial;
  }

  saveStandState(environmentId: string, state: VotiveStandState): void {
    const key = buildStorageKey(environmentId, state.standId);
    this.memoryCache.set(key, state);

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(key, JSON.stringify(state));
      } catch {
        // Ignore quota errors while keeping memory cache intact
      }
    }
  }

  resetStandState(
    environmentId: string,
    standId: string,
    options?: { readonly seedCommunityCandles?: boolean },
  ): VotiveStandState {
    const fresh = createInitialVotiveStandState(standId, {
      seedCommunityCandles: options?.seedCommunityCandles ?? false,
    });
    this.saveStandState(environmentId, fresh);
    return fresh;
  }
}
