import { describe, expect, it } from 'vitest';
import { AddPointLightUseCase } from '@application/use-cases/lighting/AddPointLightUseCase';
import { ApplyLightingPresetUseCase } from '@application/use-cases/lighting/ApplyLightingPresetUseCase';
import { RemovePointLightUseCase } from '@application/use-cases/lighting/RemovePointLightUseCase';
import { UpdateDirectionalLightUseCase } from '@application/use-cases/lighting/UpdateDirectionalLightUseCase';
import { UpdateHemisphereLightUseCase } from '@application/use-cases/lighting/UpdateHemisphereLightUseCase';
import { UpdatePointLightUseCase } from '@application/use-cases/lighting/UpdatePointLightUseCase';

describe('Lighting Use Cases', () => {
  it('orchestrates preset selection, directional/hemisphere edits, and point light lifecycle', () => {
    const applyPreset = new ApplyLightingPresetUseCase();
    const updateHemi = new UpdateHemisphereLightUseCase();
    const updateDir = new UpdateDirectionalLightUseCase();
    const addPoint = new AddPointLightUseCase();
    const updatePoint = new UpdatePointLightUseCase();
    const removePoint = new RemovePointLightUseCase();

    let config = applyPreset.execute('lamp');
    expect(config.presetId).toBe('lamp');
    expect(config.pointLights).toHaveLength(1);

    config = updateHemi.execute(config, { skyColor: '#223344', intensity: 0.7 });
    expect(config.hemisphere.skyColor).toBe('#223344');
    expect(config.hemisphere.intensity).toBe(0.7);

    config = updateDir.execute(config, { enabled: false });
    expect(config.directional.enabled).toBe(false);

    const added = addPoint.execute(config, 'ceiling');
    expect(added.addedLight).not.toBeNull();
    config = added.config;
    expect(config.pointLights).toHaveLength(2);

    const newId = added.addedLight!.id;
    config = updatePoint.execute(config, newId, { color: '#ffe0b2', distance: 650 });
    const updatedLight = config.pointLights?.find((l) => l.id === newId);
    expect(updatedLight?.color).toBe('#ffe0b2');
    expect(updatedLight?.distance).toBe(650);

    config = removePoint.execute(config, newId);
    expect(config.pointLights).toHaveLength(1);
  });
});
