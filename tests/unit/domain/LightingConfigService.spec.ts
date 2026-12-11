import { describe, expect, it } from 'vitest';
import {
  addPointLight,
  applyLightingPreset,
  directionalPositionToSpherical,
  normalizeLightingConfig,
  removePointLight,
  sphericalToDirectionalPosition,
  updateDirectionalLight,
  updateHemisphereLight,
  updatePointLight,
} from '@domain/services/LightingConfigService';
import {
  DEFAULT_LIGHTING_CONFIG,
  MAX_POINT_LIGHTS,
} from '@domain/value-objects/LightingConfig';

describe('LightingConfigService', () => {
  it('normalizes legacy lighting config without presetId or pointLights', () => {
    const normalized = normalizeLightingConfig({
      hemisphere: {
        skyColor: '#FFFFFF',
        groundColor: '#8D6E53',
        intensity: 1.5,
      },
      directional: {
        color: '#ffffff',
        intensity: 1.6,
        position: { x: 200, y: 500, z: 250 },
        shadowOpacity: 0.4,
      },
    });

    expect(normalized.presetId).toBe('custom');
    expect(normalized.hemisphere.skyColor).toBe('#ffffff');
    expect(normalized.hemisphere.groundColor).toBe('#8d6e53');
    expect(normalized.directional.enabled).toBe(true);
    expect(normalized.pointLights).toEqual([]);
  });

  it('clamps out-of-range values and sanitizes invalid colors', () => {
    const normalized = normalizeLightingConfig({
      hemisphere: {
        skyColor: 'not-a-color',
        groundColor: '#123',
        intensity: 99,
      },
      directional: {
        color: 'invalid',
        intensity: -5,
        position: { x: 100, y: 200, z: 300 },
        shadowOpacity: 2.5,
      },
    });

    expect(normalized.hemisphere.skyColor).toBe(DEFAULT_LIGHTING_CONFIG.hemisphere.skyColor);
    expect(normalized.hemisphere.groundColor).toBe(DEFAULT_LIGHTING_CONFIG.hemisphere.groundColor);
    expect(normalized.hemisphere.intensity).toBe(4);
    expect(normalized.directional.intensity).toBe(0);
    expect(normalized.directional.shadowOpacity).toBe(1);
  });

  it('applies sunlight, indoor, and lamp presets accurately', () => {
    const sun = applyLightingPreset('sunlight');
    expect(sun.presetId).toBe('sunlight');
    expect(sun.directional.intensity).toBeGreaterThan(1.5);
    expect(sun.pointLights).toHaveLength(0);

    const indoor = applyLightingPreset('indoor');
    expect(indoor.presetId).toBe('indoor');
    expect(indoor.pointLights?.length).toBe(1);
    expect(indoor.pointLights?.[0].name).toBe('Luz de Teto');

    const lamp = applyLightingPreset('lamp');
    expect(lamp.presetId).toBe('lamp');
    expect(lamp.pointLights?.length).toBe(1);
    expect(lamp.pointLights?.[0].name).toBe('Abajur');
    expect(lamp.pointLights?.[0].castShadow).toBe(true);
  });

  it('converts directional position between spherical and cartesian coordinates', () => {
    const position = sphericalToDirectionalPosition(90, 45, 500);
    const spherical = directionalPositionToSpherical(position);

    expect(spherical.azimuthDeg).toBeCloseTo(90, 0);
    expect(spherical.elevationDeg).toBeCloseTo(45, 0);
    expect(spherical.radius).toBeCloseTo(500, 0);
  });

  it('marks preset as custom when editing hemisphere or directional light', () => {
    const sun = applyLightingPreset('sunlight');
    const updatedHemi = updateHemisphereLight(sun, { intensity: 0.8 });
    expect(updatedHemi.presetId).toBe('custom');
    expect(updatedHemi.hemisphere.intensity).toBe(0.8);

    const updatedDir = updateDirectionalLight(sun, {
      azimuthDeg: 180,
      elevationDeg: 30,
      shadowOpacity: 0.6,
    });
    expect(updatedDir.presetId).toBe('custom');
    expect(updatedDir.directional.shadowOpacity).toBe(0.6);
    expect(updatedDir.directional.position.z).toBeLessThan(0);
  });

  it('adds, updates, removes point lights and enforces MAX_POINT_LIGHTS limit', () => {
    let config = applyLightingPreset('sunlight');

    const first = addPointLight(config, 'lamp');
    expect(first.addedLight).not.toBeNull();
    expect(first.addedLight?.name).toContain('Abajur');
    config = first.config;

    const lampId = first.addedLight!.id;
    config = updatePointLight(config, lampId, {
      name: 'Abajur da Sala',
      intensity: 4.5,
      position: { x: -120 },
    });

    const updated = config.pointLights?.find((l) => l.id === lampId);
    expect(updated?.name).toBe('Abajur da Sala');
    expect(updated?.intensity).toBe(4.5);
    expect(updated?.position.x).toBe(-120);

    for (let i = 0; i < MAX_POINT_LIGHTS + 2; i += 1) {
      config = addPointLight(config, 'candle').config;
    }
    expect(config.pointLights?.length).toBe(MAX_POINT_LIGHTS);

    config = removePointLight(config, lampId);
    expect(config.pointLights?.some((l) => l.id === lampId)).toBe(false);
    expect(config.pointLights?.length).toBe(MAX_POINT_LIGHTS - 1);
  });
});
