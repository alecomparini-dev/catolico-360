import type { Vector3D } from '@domain/value-objects/Vector3D';

export type LightingPresetId =
  | 'sunlight'
  | 'indoor'
  | 'lamp'
  | 'church'
  | 'overcast'
  | 'night'
  | 'custom';

export type PointLightTemplateKind = 'lamp' | 'ceiling' | 'candle';

export interface HemisphereLightConfig {
  readonly skyColor: string;
  readonly groundColor: string;
  readonly intensity: number;
}

export interface DirectionalLightConfig {
  readonly enabled?: boolean;
  readonly color: string;
  readonly intensity: number;
  readonly position: Vector3D;
  readonly shadowOpacity: number;
}

export interface PointLightConfig {
  readonly id: string;
  readonly name: string;
  readonly enabled: boolean;
  readonly color: string;
  readonly intensity: number;
  readonly position: Vector3D;
  readonly distance: number;
  readonly decay: number;
  readonly castShadow?: boolean;
}

export interface LightingConfig {
  readonly presetId?: LightingPresetId;
  readonly hemisphere: HemisphereLightConfig;
  readonly directional: DirectionalLightConfig;
  readonly pointLights?: readonly PointLightConfig[];
}

export interface LightingPresetDefinition {
  readonly id: Exclude<LightingPresetId, 'custom'>;
  readonly label: string;
  readonly description: string;
  readonly config: LightingConfig;
}

export const MAX_POINT_LIGHTS = 6;
export const DEFAULT_DIRECTIONAL_RADIUS = 580;

export const DEFAULT_LIGHTING_CONFIG: LightingConfig = {
  presetId: 'sunlight',
  hemisphere: {
    skyColor: '#ffffff',
    groundColor: '#8d6e53',
    intensity: 1.5,
  },
  directional: {
    enabled: true,
    color: '#ffffff',
    intensity: 1.6,
    position: { x: 200, y: 500, z: 250 },
    shadowOpacity: 0.4,
  },
  pointLights: [],
};

export const LIGHTING_PRESETS: readonly LightingPresetDefinition[] = [
  {
    id: 'sunlight',
    label: 'Luz do Sol',
    description: 'Luz solar direta com céu claro e sombras nítidas no chão.',
    config: {
      presetId: 'sunlight',
      hemisphere: {
        skyColor: '#d9eeff',
        groundColor: '#8d6e53',
        intensity: 1.3,
      },
      directional: {
        enabled: true,
        color: '#fff4dc',
        intensity: 2.1,
        position: { x: 240, y: 480, z: 220 },
        shadowOpacity: 0.45,
      },
      pointLights: [],
    },
  },
  {
    id: 'indoor',
    label: 'Luz Interna',
    description: 'Iluminação residencial equilibrada com luz de teto suave.',
    config: {
      presetId: 'indoor',
      hemisphere: {
        skyColor: '#fff5e4',
        groundColor: '#6e5c4f',
        intensity: 1.35,
      },
      directional: {
        enabled: true,
        color: '#ffeed6',
        intensity: 0.85,
        position: { x: 90, y: 460, z: 110 },
        shadowOpacity: 0.25,
      },
      pointLights: [
        {
          id: 'light-ceiling-1',
          name: 'Luz de Teto',
          enabled: true,
          color: '#fff1d6',
          intensity: 1.8,
          position: { x: 0, y: 180, z: 60 },
          distance: 700,
          decay: 0,
          castShadow: false,
        },
      ],
    },
  },
  {
    id: 'lamp',
    label: 'Abajur',
    description: 'Ambiente aconchegante com ponto de luz quente e localizada.',
    config: {
      presetId: 'lamp',
      hemisphere: {
        skyColor: '#48526b',
        groundColor: '#2c231c',
        intensity: 0.55,
      },
      directional: {
        enabled: true,
        color: '#ffd09b',
        intensity: 0.25,
        position: { x: 160, y: 240, z: 140 },
        shadowOpacity: 0.3,
      },
      pointLights: [
        {
          id: 'light-lamp-1',
          name: 'Abajur',
          enabled: true,
          color: '#ff9d42',
          intensity: 3.2,
          position: { x: 110, y: -30, z: 120 },
          distance: 440,
          decay: 0,
          castShadow: true,
        },
      ],
    },
  },
  {
    id: 'church',
    label: 'Igreja / Velas',
    description: 'Luz suave de vitrais combinada com brilho quente de velas.',
    config: {
      presetId: 'church',
      hemisphere: {
        skyColor: '#b8c6de',
        groundColor: '#5c4028',
        intensity: 0.9,
      },
      directional: {
        enabled: true,
        color: '#ffdca8',
        intensity: 1.1,
        position: { x: 280, y: 360, z: -120 },
        shadowOpacity: 0.35,
      },
      pointLights: [
        {
          id: 'light-candle-1',
          name: 'Velas / Altar',
          enabled: true,
          color: '#ffae52',
          intensity: 2.1,
          position: { x: -80, y: -50, z: 140 },
          distance: 480,
          decay: 0,
          castShadow: false,
        },
      ],
    },
  },
  {
    id: 'overcast',
    label: 'Dia Nublado',
    description: 'Claridade difusa sem contraste forte e sombra bem leve.',
    config: {
      presetId: 'overcast',
      hemisphere: {
        skyColor: '#dce7f5',
        groundColor: '#7a756f',
        intensity: 1.65,
      },
      directional: {
        enabled: true,
        color: '#eef4ff',
        intensity: 0.7,
        position: { x: 100, y: 520, z: 100 },
        shadowOpacity: 0.18,
      },
      pointLights: [],
    },
  },
  {
    id: 'night',
    label: 'Noite / Luar',
    description: 'Iluminação noturna fria e discreta com sombras sutis.',
    config: {
      presetId: 'night',
      hemisphere: {
        skyColor: '#4c6899',
        groundColor: '#1a2030',
        intensity: 0.6,
      },
      directional: {
        enabled: true,
        color: '#9bb8ff',
        intensity: 0.95,
        position: { x: -240, y: 420, z: 180 },
        shadowOpacity: 0.3,
      },
      pointLights: [],
    },
  },
] as const;

export function getLightingPreset(
  presetId: Exclude<LightingPresetId, 'custom'>,
): LightingPresetDefinition {
  const found = LIGHTING_PRESETS.find((preset) => preset.id === presetId);
  return found ?? LIGHTING_PRESETS[0];
}
