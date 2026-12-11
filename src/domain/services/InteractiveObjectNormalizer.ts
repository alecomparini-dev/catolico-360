import {
  DEFAULT_INTERACTION_APPROACH_RADIUS,
  DEFAULT_INTERACTION_KIND,
  MAX_INTERACTION_APPROACH_RADIUS,
  MIN_INTERACTION_APPROACH_RADIUS,
  type InteractiveObjectConfig,
} from '@domain/entities/InteractiveObject';
import type { OccluderBlockConfig } from '@domain/entities/OccluderBlock';
import { normalizeOccluderToSceneObject } from '@domain/services/SceneObjectNormalizer';
import { clamp } from '@shared/math/geometry2d';

function finiteOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function clampApproachRadius(value: unknown): number {
  return clamp(
    finiteOr(value, DEFAULT_INTERACTION_APPROACH_RADIUS),
    MIN_INTERACTION_APPROACH_RADIUS,
    MAX_INTERACTION_APPROACH_RADIUS,
  );
}

export function normalizeInteractionKind(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_INTERACTION_KIND;
  const trimmed = value.trim().toLowerCase();
  return trimmed.length > 0 ? trimmed : DEFAULT_INTERACTION_KIND;
}

export function normalizeInteractiveObject(
  raw: unknown,
  floorY: number,
  fallbackIndex = 0,
): InteractiveObjectConfig | null {
  if (!raw || typeof raw !== 'object') return null;

  const base = normalizeOccluderToSceneObject(raw as OccluderBlockConfig, floorY, fallbackIndex);
  if (!base) return null;

  const record = raw as Record<string, unknown>;
  const hasExplicitId = typeof record.id === 'string' && record.id.trim().length > 0;
  const hasExplicitName = typeof record.name === 'string' && record.name.trim().length > 0;

  return {
    ...base,
    id: hasExplicitId ? base.id : `interaction-${fallbackIndex + 1}`,
    name: hasExplicitName ? base.name : `Interação ${fallbackIndex + 1}`,
    interactionKind: normalizeInteractionKind(record.interactionKind),
    approachRadius: clampApproachRadius(record.approachRadius),
    enabled: record.enabled !== false,
  };
}

export function normalizeInteractiveObjectList(
  items: readonly InteractiveObjectConfig[] | null | undefined,
  floorY: number,
): InteractiveObjectConfig[] {
  if (!Array.isArray(items)) return [];
  const result: InteractiveObjectConfig[] = [];
  for (let i = 0; i < items.length; i++) {
    const normalized = normalizeInteractiveObject(items[i], floorY, i);
    if (normalized) {
      result.push(normalized);
    }
  }
  return result;
}
