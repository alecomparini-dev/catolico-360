import {
  computeInteractionExitThreshold,
  hasAvatarLeftInteractionZone,
  type ComputeExitThresholdParams,
} from '@domain/services/InteractiveObjectApproachService';
import type { Vector2D } from '@domain/value-objects/Vector2D';

export interface EvaluateInteractionLeaveInput {
  readonly avatarPos: Vector2D;
  readonly targetFootprint: readonly Vector2D[];
  readonly targetCenter: Vector2D;
  readonly exitThreshold: number;
}

/**
 * Use Case: Computes the exit threshold for an arrived interaction and evaluates
 * whether the avatar has moved away from the interactive object's zone.
 */
export class EvaluateInteractionLeaveUseCase {
  computeExitThreshold(params: ComputeExitThresholdParams): number {
    return computeInteractionExitThreshold(params);
  }

  hasLeftZone(input: EvaluateInteractionLeaveInput): boolean {
    return hasAvatarLeftInteractionZone(
      input.avatarPos,
      input.targetFootprint,
      input.targetCenter,
      input.exitThreshold,
    );
  }
}
