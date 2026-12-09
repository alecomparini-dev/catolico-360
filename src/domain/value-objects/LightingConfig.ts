import type { Vector3D } from '@domain/value-objects/Vector3D';

export interface HemisphereLightConfig {
  readonly skyColor: string;
  readonly groundColor: string;
  readonly intensity: number;
}

export interface DirectionalLightConfig {
  readonly color: string;
  readonly intensity: number;
  readonly position: Vector3D;
  readonly shadowOpacity: number;
}

export interface LightingConfig {
  readonly hemisphere: HemisphereLightConfig;
  readonly directional: DirectionalLightConfig;
}

export const DEFAULT_LIGHTING_CONFIG: LightingConfig = {
  hemisphere: {
    skyColor: '#ffffff',
    groundColor: '#8d6e53',
    intensity: 1.5,
  },
  directional: {
    color: '#ffffff',
    intensity: 1.6,
    position: { x: 200, y: 500, z: 250 },
    shadowOpacity: 0.4,
  },
};
