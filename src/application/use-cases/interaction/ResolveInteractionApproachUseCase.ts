import {
  resolveInteractionApproachDestination,
  type ResolveApproachParams,
  type ResolvedApproachDestination,
} from '@domain/services/InteractiveObjectApproachService';

/**
 * Use Case: Calculates the optimal walkable approach point for the avatar
 * when the user clicks an interactive object, preserving the avatar's incoming
 * angle and breathing space ("suspiro").
 */
export class ResolveInteractionApproachUseCase {
  execute(params: ResolveApproachParams): ResolvedApproachDestination | null {
    return resolveInteractionApproachDestination(params);
  }
}
