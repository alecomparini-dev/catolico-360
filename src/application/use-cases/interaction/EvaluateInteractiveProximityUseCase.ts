import {
  computeInteractiveProximityIntensity,
  findInteractiveObjectsInProximity,
  type InteractiveProximityCandidate,
} from '@domain/services/InteractiveObjectApproachService';
import type { Vector2D } from '@domain/value-objects/Vector2D';

export interface EvaluateInteractiveProximityInput {
  readonly avatarPos: Vector2D;
  readonly candidates: readonly InteractiveProximityCandidate[];
  readonly margin?: number;
  readonly discoveryBuffer?: number;
}

export interface InteractiveProximityMatch {
  readonly id: string;
  readonly intensity: number;
}

/**
 * Use Case: Determines which interactive objects are currently within
 * proximity of the avatar so they can show their subtle visual outline.
 */
export class EvaluateInteractiveProximityUseCase {
  execute(input: EvaluateInteractiveProximityInput): string[] {
    return findInteractiveObjectsInProximity(input.avatarPos, input.candidates, input.margin);
  }

  executeWithIntensity(input: EvaluateInteractiveProximityInput): InteractiveProximityMatch[] {
    const matches: InteractiveProximityMatch[] = [];
    for (const candidate of input.candidates) {
      if (!candidate.enabled) continue;
      const intensity = computeInteractiveProximityIntensity(
        input.avatarPos,
        candidate.footprint,
        candidate.center,
        candidate.approachRadius,
        input.discoveryBuffer,
      );
      if (intensity > 0) {
        matches.push({ id: candidate.id, intensity });
      }
    }
    return matches;
  }
}
