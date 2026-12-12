import type { SceneObjectConfig } from '@domain/entities/OccluderBlock';
import type { Vector3D } from '@domain/value-objects/Vector3D';

export const DEFAULT_INTERACTION_APPROACH_RADIUS = 90;
export const MIN_INTERACTION_APPROACH_RADIUS = 25;
export const MAX_INTERACTION_APPROACH_RADIUS = 400;
export const DEFAULT_INTERACTION_KIND = 'generic';
export const INTERACTION_KIND_VELARIO_DIGITAL = 'velario-digital';

export const DEFAULT_VELARIO_BOX_DIMENSIONS = {
  width: 88,
  height: 122,
  depth: 56,
  approachRadius: 95,
} as const;

/**
 * A generic interactive 3D object positioned in the environment.
 * Shares all 3D geometry, occlusion, and collision properties of SceneObjectConfig,
 * plus interaction-specific parameters (approach radius, kind, enabled state).
 */
export interface InteractiveObjectConfig extends SceneObjectConfig {
  readonly interactionKind: string;
  readonly approachRadius: number;
  readonly enabled: boolean;
}

/**
 * Metadata-only slice for interactive objects, useful when composing over SceneObjectConfig.
 */
export interface InteractiveObjectMetadata {
  readonly interactionKind: string;
  readonly approachRadius: number;
  readonly enabled: boolean;
}

/**
 * Generic domain event emitted when the avatar arrives within an interactive object's
 * approach radius after clicking it, ready for specific interaction handlers to plug in.
 */
export interface InteractiveObjectArrivalEvent {
  readonly objectId: string;
  readonly objectName: string;
  readonly interactionKind: string;
  readonly approachPoint: Vector3D;
  readonly objectCenter: Vector3D;
}

/**
 * Generic domain event emitted when the avatar moves away from an active
 * interactive object's approach zone so its interaction menu can close.
 */
export interface InteractiveObjectLeaveEvent {
  readonly objectId: string;
  readonly objectName: string;
  readonly interactionKind: string;
}

export function createDefaultInteractiveMetadata(): InteractiveObjectMetadata {
  return {
    interactionKind: DEFAULT_INTERACTION_KIND,
    approachRadius: DEFAULT_INTERACTION_APPROACH_RADIUS,
    enabled: true,
  };
}
