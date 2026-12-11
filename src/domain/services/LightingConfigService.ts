import {
  DEFAULT_DIRECTIONAL_RADIUS,
  DEFAULT_LIGHTING_CONFIG,
  getLightingPreset,
  LIGHTING_PRESETS,
  MAX_POINT_LIGHTS,
  type DirectionalLightConfig,
  type HemisphereLightConfig,
  type LightingConfig,
  type LightingPresetId,
  type PointLightConfig,
  type PointLightTemplateKind,
} from '@domain/value-objects/LightingConfig';
import type { Vector3D } from '@domain/value-objects/Vector3D';

export interface DirectionalSphericalCoords {
  readonly azimuthDeg: number;
  readonly elevationDeg: number;
  readonly radius: number;
}

export interface DirectionalLightPatch {
  readonly enabled?: boolean;
  readonly color?: string;
  readonly intensity?: number;
  readonly position?: Vector3D;
  readonly azimuthDeg?: number;
  readonly elevationDeg?: number;
  readonly shadowOpacity?: number;
}

export interface PointLightPatch {
  readonly name?: string;
  readonly enabled?: boolean;
  readonly color?: string;
  readonly intensity?: number;
  readonly position?: Partial<Vector3D>;
  readonly distance?: number;
  readonly decay?: number;
  readonly castShadow?: boolean;
}

const VALID_HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const VALID_PRESET_IDS: ReadonlySet<string> = new Set<LightingPresetId>([
  'custom',
  ...LIGHTING_PRESETS.map((preset) => preset.id),
]);

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === 'string' && VALID_HEX_COLOR.test(value.trim())) {
    return value.trim().toLowerCase();
  }
  return fallback;
}

function sanitizeVector3D(raw: Partial<Vector3D> | undefined, fallback: Vector3D): Vector3D {
  return {
    x: roundTo(typeof raw?.x === 'number' && Number.isFinite(raw.x) ? raw.x : fallback.x, 2),
    y: roundTo(typeof raw?.y === 'number' && Number.isFinite(raw.y) ? raw.y : fallback.y, 2),
    z: roundTo(typeof raw?.z === 'number' && Number.isFinite(raw.z) ? raw.z : fallback.z, 2),
  };
}

function sanitizePointLight(raw: Partial<PointLightConfig>, index: number): PointLightConfig {
  const fallbackId = `light-point-${index + 1}`;
  const id =
    typeof raw.id === 'string' && raw.id.trim().length > 0 ? raw.id.trim() : fallbackId;
  const name =
    typeof raw.name === 'string' && raw.name.trim().length > 0
      ? raw.name.trim()
      : `Luz ${index + 1}`;

  return {
    id,
    name,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : true,
    color: sanitizeHexColor(raw.color, '#ff9d42'),
    intensity: roundTo(clamp(typeof raw.intensity === 'number' ? raw.intensity : 2.5, 0, 10), 2),
    position: sanitizeVector3D(raw.position, { x: 100, y: -30, z: 120 }),
    distance: roundTo(clamp(typeof raw.distance === 'number' ? raw.distance : 450, 50, 2000), 1),
    decay: roundTo(clamp(typeof raw.decay === 'number' ? raw.decay : 0, 0, 2), 2),
    castShadow: Boolean(raw.castShadow),
  };
}

export function normalizeLightingConfig(raw?: Partial<LightingConfig> | null): LightingConfig {
  const rawPreset = raw?.presetId;
  const presetId: LightingPresetId =
    typeof rawPreset === 'string' && VALID_PRESET_IDS.has(rawPreset)
      ? (rawPreset as LightingPresetId)
      : 'custom';

  const rawHemi = raw?.hemisphere;
  const hemisphere: HemisphereLightConfig = {
    skyColor: sanitizeHexColor(rawHemi?.skyColor, DEFAULT_LIGHTING_CONFIG.hemisphere.skyColor),
    groundColor: sanitizeHexColor(
      rawHemi?.groundColor,
      DEFAULT_LIGHTING_CONFIG.hemisphere.groundColor,
    ),
    intensity: roundTo(
      clamp(
        typeof rawHemi?.intensity === 'number'
          ? rawHemi.intensity
          : DEFAULT_LIGHTING_CONFIG.hemisphere.intensity,
        0,
        4,
      ),
      2,
    ),
  };

  const rawDir = raw?.directional;
  const directional: DirectionalLightConfig = {
    enabled: typeof rawDir?.enabled === 'boolean' ? rawDir.enabled : true,
    color: sanitizeHexColor(rawDir?.color, DEFAULT_LIGHTING_CONFIG.directional.color),
    intensity: roundTo(
      clamp(
        typeof rawDir?.intensity === 'number'
          ? rawDir.intensity
          : DEFAULT_LIGHTING_CONFIG.directional.intensity,
        0,
        5,
      ),
      2,
    ),
    position: sanitizeVector3D(rawDir?.position, DEFAULT_LIGHTING_CONFIG.directional.position),
    shadowOpacity: roundTo(
      clamp(
        typeof rawDir?.shadowOpacity === 'number'
          ? rawDir.shadowOpacity
          : DEFAULT_LIGHTING_CONFIG.directional.shadowOpacity,
        0,
        1,
      ),
      2,
    ),
  };

  const rawPoints = Array.isArray(raw?.pointLights) ? raw.pointLights : [];
  const pointLights = rawPoints
    .slice(0, MAX_POINT_LIGHTS)
    .map((light, index) => sanitizePointLight(light, index));

  return {
    presetId,
    hemisphere,
    directional,
    pointLights,
  };
}

export function applyLightingPreset(
  presetId: Exclude<LightingPresetId, 'custom'>,
): LightingConfig {
  const preset = getLightingPreset(presetId);
  return normalizeLightingConfig(preset.config);
}

export function sphericalToDirectionalPosition(
  azimuthDeg: number,
  elevationDeg: number,
  radius: number = DEFAULT_DIRECTIONAL_RADIUS,
): Vector3D {
  const clampedElev = clamp(elevationDeg, 5, 89.5);
  const normalizedAz = ((azimuthDeg % 360) + 360) % 360;
  const safeRadius = clamp(radius, 100, 1200);

  const azRad = (normalizedAz * Math.PI) / 180;
  const elevRad = (clampedElev * Math.PI) / 180;
  const horizontal = safeRadius * Math.cos(elevRad);

  return {
    x: roundTo(horizontal * Math.sin(azRad), 2),
    y: roundTo(safeRadius * Math.sin(elevRad), 2),
    z: roundTo(horizontal * Math.cos(azRad), 2),
  };
}

export function directionalPositionToSpherical(position: Vector3D): DirectionalSphericalCoords {
  const { x, y, z } = position;
  const radius = Math.hypot(x, y, z);
  if (radius < 1e-4) {
    return { azimuthDeg: 0, elevationDeg: 60, radius: DEFAULT_DIRECTIONAL_RADIUS };
  }

  const elevationRad = Math.asin(clamp(y / radius, -1, 1));
  const azimuthRad = Math.atan2(x, z);
  const azimuthDeg = ((azimuthRad * 180) / Math.PI + 360) % 360;
  const elevationDeg = clamp((elevationRad * 180) / Math.PI, 5, 89.5);

  return {
    azimuthDeg: roundTo(azimuthDeg, 1),
    elevationDeg: roundTo(elevationDeg, 1),
    radius: roundTo(radius, 1),
  };
}

export function updateHemisphereLight(
  config: LightingConfig,
  patch: Partial<HemisphereLightConfig>,
): LightingConfig {
  const current = normalizeLightingConfig(config);
  return normalizeLightingConfig({
    ...current,
    presetId: 'custom',
    hemisphere: {
      ...current.hemisphere,
      ...patch,
    },
  });
}

export function updateDirectionalLight(
  config: LightingConfig,
  patch: DirectionalLightPatch,
): LightingConfig {
  const current = normalizeLightingConfig(config);
  let nextPosition = current.directional.position;

  if (patch.position) {
    nextPosition = patch.position;
  } else if (typeof patch.azimuthDeg === 'number' || typeof patch.elevationDeg === 'number') {
    const spherical = directionalPositionToSpherical(current.directional.position);
    nextPosition = sphericalToDirectionalPosition(
      patch.azimuthDeg ?? spherical.azimuthDeg,
      patch.elevationDeg ?? spherical.elevationDeg,
      spherical.radius,
    );
  }

  return normalizeLightingConfig({
    ...current,
    presetId: 'custom',
    directional: {
      enabled: patch.enabled ?? current.directional.enabled,
      color: patch.color ?? current.directional.color,
      intensity: patch.intensity ?? current.directional.intensity,
      position: nextPosition,
      shadowOpacity: patch.shadowOpacity ?? current.directional.shadowOpacity,
    },
  });
}

function buildPointLightTemplate(
  kind: PointLightTemplateKind,
  index: number,
  existingIds: ReadonlySet<string>,
): PointLightConfig {
  let suffix = index + 1;
  let id = `light-${kind}-${suffix}`;
  while (existingIds.has(id)) {
    suffix += 1;
    id = `light-${kind}-${suffix}`;
  }

  if (kind === 'ceiling') {
    return {
      id,
      name: `Luz de Teto ${suffix}`,
      enabled: true,
      color: '#fff1d6',
      intensity: 2.0,
      position: { x: 0, y: 180, z: 40 },
      distance: 700,
      decay: 0,
      castShadow: false,
    };
  }

  if (kind === 'candle') {
    return {
      id,
      name: `Vela ${suffix}`,
      enabled: true,
      color: '#ffae52',
      intensity: 2.2,
      position: { x: -70, y: -60, z: 130 },
      distance: 380,
      decay: 0,
      castShadow: false,
    };
  }

  return {
    id,
    name: `Abajur ${suffix}`,
    enabled: true,
    color: '#ff9d42',
    intensity: 3.0,
    position: { x: 110, y: -30, z: 120 },
    distance: 440,
    decay: 0,
    castShadow: true,
  };
}

export function addPointLight(
  config: LightingConfig,
  kind: PointLightTemplateKind = 'lamp',
): { readonly config: LightingConfig; readonly addedLight: PointLightConfig | null } {
  const current = normalizeLightingConfig(config);
  const existing = current.pointLights ?? [];
  if (existing.length >= MAX_POINT_LIGHTS) {
    return { config: current, addedLight: null };
  }

  const existingIds = new Set(existing.map((light) => light.id));
  const newLight = buildPointLightTemplate(kind, existing.length, existingIds);

  return {
    config: normalizeLightingConfig({
      ...current,
      presetId: 'custom',
      pointLights: [...existing, newLight],
    }),
    addedLight: newLight,
  };
}

export function updatePointLight(
  config: LightingConfig,
  id: string,
  patch: PointLightPatch,
): LightingConfig {
  const current = normalizeLightingConfig(config);
  const existing = current.pointLights ?? [];
  const nextPointLights = existing.map((light) => {
    if (light.id !== id) return light;
    return {
      ...light,
      name: patch.name ?? light.name,
      enabled: patch.enabled ?? light.enabled,
      color: patch.color ?? light.color,
      intensity: patch.intensity ?? light.intensity,
      position: {
        x: patch.position?.x ?? light.position.x,
        y: patch.position?.y ?? light.position.y,
        z: patch.position?.z ?? light.position.z,
      },
      distance: patch.distance ?? light.distance,
      decay: patch.decay ?? light.decay,
      castShadow: patch.castShadow ?? light.castShadow,
    };
  });

  return normalizeLightingConfig({
    ...current,
    presetId: 'custom',
    pointLights: nextPointLights,
  });
}

export function removePointLight(config: LightingConfig, id: string): LightingConfig {
  const current = normalizeLightingConfig(config);
  const existing = current.pointLights ?? [];
  const nextPointLights = existing.filter((light) => light.id !== id);

  return normalizeLightingConfig({
    ...current,
    presetId: 'custom',
    pointLights: nextPointLights,
  });
}
