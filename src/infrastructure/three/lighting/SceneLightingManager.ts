import * as THREE from 'three';
import type {
  IStudioLightingPort,
  StudioLightingSnapshot,
} from '@application/dtos/StudioLightingDTO';
import { AddPointLightUseCase } from '@application/use-cases/lighting/AddPointLightUseCase';
import { ApplyLightingPresetUseCase } from '@application/use-cases/lighting/ApplyLightingPresetUseCase';
import { RemovePointLightUseCase } from '@application/use-cases/lighting/RemovePointLightUseCase';
import { UpdateDirectionalLightUseCase } from '@application/use-cases/lighting/UpdateDirectionalLightUseCase';
import { UpdateHemisphereLightUseCase } from '@application/use-cases/lighting/UpdateHemisphereLightUseCase';
import { UpdatePointLightUseCase } from '@application/use-cases/lighting/UpdatePointLightUseCase';
import {
  directionalPositionToSpherical,
  normalizeLightingConfig,
  type DirectionalLightPatch,
  type PointLightPatch,
} from '@domain/services/LightingConfigService';
import {
  DEFAULT_LIGHTING_CONFIG,
  type HemisphereLightConfig,
  type LightingConfig,
  type LightingPresetId,
  type PointLightConfig,
  type PointLightTemplateKind,
} from '@domain/value-objects/LightingConfig';

export interface SceneLightingManagerOptions {
  readonly scene: THREE.Scene;
  readonly isStudio: boolean;
  readonly getShadowMaterial?: () => THREE.ShadowMaterial | null;
}

type LightingListener = (snapshot: StudioLightingSnapshot) => void;

export class SceneLightingManager implements IStudioLightingPort {
  private readonly scene: THREE.Scene;
  private readonly isStudio: boolean;
  private readonly getShadowMaterial: () => THREE.ShadowMaterial | null;

  private readonly hemiLight: THREE.HemisphereLight;
  private readonly dirLight: THREE.DirectionalLight;
  private readonly pointLightsGroup: THREE.Group;
  private readonly helpersGroup: THREE.Group;
  private readonly pointLightInstances = new Map<string, THREE.PointLight>();

  private readonly applyPresetUseCase = new ApplyLightingPresetUseCase();
  private readonly updateHemisphereUseCase = new UpdateHemisphereLightUseCase();
  private readonly updateDirectionalUseCase = new UpdateDirectionalLightUseCase();
  private readonly addPointLightUseCase = new AddPointLightUseCase();
  private readonly updatePointLightUseCase = new UpdatePointLightUseCase();
  private readonly removePointLightUseCase = new RemovePointLightUseCase();

  private readonly listeners = new Set<LightingListener>();

  private config: LightingConfig = normalizeLightingConfig(DEFAULT_LIGHTING_CONFIG);
  private selectedPointLightId: string | null = null;
  private showHelpers = false;

  constructor(options: SceneLightingManagerOptions) {
    this.scene = options.scene;
    this.isStudio = options.isStudio;
    this.getShadowMaterial = options.getShadowMaterial ?? (() => null);

    this.hemiLight = new THREE.HemisphereLight(0xffffff, 0x8d6e53, 1.5);
    this.hemiLight.position.set(0, 300, 0);
    this.scene.add(this.hemiLight);

    this.dirLight = new THREE.DirectionalLight(0xffffff, 1.6);
    this.dirLight.position.set(200, 500, 250);
    this.dirLight.castShadow = true;
    this.dirLight.shadow.mapSize.set(1024, 1024);
    this.dirLight.shadow.camera.top = 600;
    this.dirLight.shadow.camera.bottom = -600;
    this.dirLight.shadow.camera.left = -600;
    this.dirLight.shadow.camera.right = 600;
    this.dirLight.shadow.camera.near = 10;
    this.dirLight.shadow.camera.far = 1400;
    this.dirLight.shadow.bias = -0.0005;
    this.scene.add(this.dirLight);

    this.pointLightsGroup = new THREE.Group();
    this.pointLightsGroup.name = 'ScenePointLightsGroup';
    this.scene.add(this.pointLightsGroup);

    this.helpersGroup = new THREE.Group();
    this.helpersGroup.name = 'StudioLightingHelpersGroup';
    this.helpersGroup.visible = false;
    this.scene.add(this.helpersGroup);

    this.syncThreeLights();
  }

  applyConfig(raw?: Partial<LightingConfig> | null): void {
    this.config = normalizeLightingConfig(raw ?? DEFAULT_LIGHTING_CONFIG);
    const pointLights = this.config.pointLights ?? [];
    if (
      this.selectedPointLightId &&
      !pointLights.some((light) => light.id === this.selectedPointLightId)
    ) {
      this.selectedPointLightId = pointLights[0]?.id ?? null;
    } else if (!this.selectedPointLightId && pointLights.length > 0) {
      this.selectedPointLightId = pointLights[0].id;
    }

    this.syncThreeLights();
    this.emit();
  }

  serializeConfig(): LightingConfig {
    return normalizeLightingConfig(this.config);
  }

  getHelpersGroup(): THREE.Group {
    return this.helpersGroup;
  }

  getStateSnapshot(): StudioLightingSnapshot {
    return {
      config: this.config,
      directionalSpherical: directionalPositionToSpherical(this.config.directional.position),
      selectedPointLightId: this.selectedPointLightId,
      showHelpers: this.showHelpers,
    };
  }

  subscribe(listener: LightingListener): () => void {
    this.listeners.add(listener);
    listener(this.getStateSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  applyPreset(presetId: Exclude<LightingPresetId, 'custom'>): void {
    this.config = this.applyPresetUseCase.execute(presetId);
    const pointLights = this.config.pointLights ?? [];
    this.selectedPointLightId = pointLights[0]?.id ?? null;
    this.syncThreeLights();
    this.emit();
  }

  updateHemisphere(patch: Partial<HemisphereLightConfig>): void {
    this.config = this.updateHemisphereUseCase.execute(this.config, patch);
    this.syncThreeLights();
    this.emit();
  }

  updateDirectional(patch: DirectionalLightPatch): void {
    this.config = this.updateDirectionalUseCase.execute(this.config, patch);
    this.syncThreeLights();
    this.emit();
  }

  addPointLight(kind: PointLightTemplateKind = 'lamp'): void {
    const result = this.addPointLightUseCase.execute(this.config, kind);
    this.config = result.config;
    if (result.addedLight) {
      this.selectedPointLightId = result.addedLight.id;
    }
    this.syncThreeLights();
    this.emit();
  }

  selectPointLight(id: string | null): void {
    const pointLights = this.config.pointLights ?? [];
    if (id && pointLights.some((light) => light.id === id)) {
      this.selectedPointLightId = id;
    } else {
      this.selectedPointLightId = pointLights[0]?.id ?? null;
    }
    this.rebuildHelpers();
    this.emit();
  }

  updatePointLight(id: string, patch: PointLightPatch): void {
    this.config = this.updatePointLightUseCase.execute(this.config, id, patch);
    this.syncThreeLights();
    this.emit();
  }

  removePointLight(id: string): void {
    this.config = this.removePointLightUseCase.execute(this.config, id);
    const pointLights = this.config.pointLights ?? [];
    if (this.selectedPointLightId === id) {
      this.selectedPointLightId = pointLights[0]?.id ?? null;
    }
    this.syncThreeLights();
    this.emit();
  }

  setShowHelpers(visible: boolean): void {
    this.showHelpers = this.isStudio && Boolean(visible);
    this.rebuildHelpers();
    this.emit();
  }

  resetToDefault(): void {
    this.applyConfig(DEFAULT_LIGHTING_CONFIG);
  }

  dispose(): void {
    this.scene.remove(this.hemiLight);
    this.scene.remove(this.dirLight);
    this.scene.remove(this.pointLightsGroup);
    this.clearHelpers();
    this.scene.remove(this.helpersGroup);
    for (const light of this.pointLightInstances.values()) {
      light.dispose();
    }
    this.pointLightInstances.clear();
    this.listeners.clear();
  }

  private emit(): void {
    const snapshot = this.getStateSnapshot();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private syncThreeLights(): void {
    // 1. Hemisphere Light
    this.hemiLight.color.set(this.config.hemisphere.skyColor);
    this.hemiLight.groundColor.set(this.config.hemisphere.groundColor);
    this.hemiLight.intensity = this.config.hemisphere.intensity;

    // 2. Directional Light
    const dirEnabled = this.config.directional.enabled !== false;
    this.dirLight.visible = dirEnabled;
    this.dirLight.color.set(this.config.directional.color);
    this.dirLight.intensity = dirEnabled ? this.config.directional.intensity : 0;
    this.dirLight.position.set(
      this.config.directional.position.x,
      this.config.directional.position.y,
      this.config.directional.position.z,
    );
    this.dirLight.castShadow = dirEnabled && this.config.directional.shadowOpacity > 0.005;

    // 3. Floor Shadow Opacity
    const shadowMaterial = this.getShadowMaterial();
    if (shadowMaterial) {
      shadowMaterial.opacity = this.config.directional.shadowOpacity;
      shadowMaterial.needsUpdate = true;
    }

    // 4. Point Lights (Abajur / Luminária / Vela)
    const desiredLights = this.config.pointLights ?? [];
    const desiredIds = new Set(desiredLights.map((light) => light.id));

    for (const [id, instance] of this.pointLightInstances.entries()) {
      if (!desiredIds.has(id)) {
        this.pointLightsGroup.remove(instance);
        instance.dispose();
        this.pointLightInstances.delete(id);
      }
    }

    for (const lightCfg of desiredLights) {
      let instance = this.pointLightInstances.get(lightCfg.id);
      if (!instance) {
        instance = this.createThreePointLight(lightCfg);
        this.pointLightsGroup.add(instance);
        this.pointLightInstances.set(lightCfg.id, instance);
      }
      this.applyPointLightConfig(instance, lightCfg);
    }

    // 5. Studio Helpers
    this.rebuildHelpers();
  }

  private createThreePointLight(cfg: PointLightConfig): THREE.PointLight {
    const light = new THREE.PointLight(cfg.color, cfg.intensity, cfg.distance, cfg.decay);
    light.shadow.mapSize.set(512, 512);
    light.shadow.bias = -0.002;
    light.shadow.camera.near = 5;
    light.shadow.camera.far = Math.max(200, cfg.distance);
    return light;
  }

  private applyPointLightConfig(instance: THREE.PointLight, cfg: PointLightConfig): void {
    instance.visible = cfg.enabled;
    instance.color.set(cfg.color);
    instance.intensity = cfg.enabled ? cfg.intensity : 0;
    instance.distance = cfg.distance;
    instance.decay = cfg.decay;
    instance.position.set(cfg.position.x, cfg.position.y, cfg.position.z);
    instance.castShadow = Boolean(cfg.enabled && cfg.castShadow);
    instance.shadow.camera.far = Math.max(200, cfg.distance);
    instance.shadow.camera.updateProjectionMatrix();
  }

  private clearHelpers(): void {
    while (this.helpersGroup.children.length > 0) {
      const child = this.helpersGroup.children[0];
      this.helpersGroup.remove(child);
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose();
        if (Array.isArray(child.material)) {
          child.material.forEach((mat) => mat.dispose());
        } else {
          child.material.dispose();
        }
      }
    }
  }

  private rebuildHelpers(): void {
    this.clearHelpers();

    if (!this.isStudio || !this.showHelpers) {
      this.helpersGroup.visible = false;
      return;
    }

    this.helpersGroup.visible = true;

    // Directional light visual indicator (scaled to radius 220 so it stays visible inside the 360° room)
    if (this.config.directional.enabled !== false) {
      const dirVec = new THREE.Vector3(
        this.config.directional.position.x,
        this.config.directional.position.y,
        this.config.directional.position.z,
      );
      if (dirVec.lengthSq() > 1e-4) {
        dirVec.normalize().multiplyScalar(220);
        const sunColor = new THREE.Color(this.config.directional.color);

        const sunMesh = new THREE.Mesh(
          new THREE.SphereGeometry(12, 16, 16),
          new THREE.MeshBasicMaterial({ color: sunColor, depthTest: false }),
        );
        sunMesh.position.copy(dirVec);
        sunMesh.renderOrder = 25;
        this.helpersGroup.add(sunMesh);

        const lineGeo = new THREE.BufferGeometry().setFromPoints([
          dirVec,
          new THREE.Vector3(0, -140, 0),
        ]);
        const lineMat = new THREE.LineBasicMaterial({
          color: sunColor,
          transparent: true,
          opacity: 0.65,
          depthTest: false,
        });
        const rayLine = new THREE.Line(lineGeo, lineMat);
        rayLine.renderOrder = 24;
        this.helpersGroup.add(rayLine);
      }
    }

    // Point light visual bulbs
    for (const lightCfg of this.config.pointLights ?? []) {
      const isSelected = lightCfg.id === this.selectedPointLightId;
      const bulbColor = new THREE.Color(lightCfg.color);
      const radius = isSelected ? 11 : 8;

      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 16, 16),
        new THREE.MeshBasicMaterial({
          color: bulbColor,
          transparent: true,
          opacity: lightCfg.enabled ? 0.95 : 0.35,
          depthTest: false,
        }),
      );
      bulb.position.set(lightCfg.position.x, lightCfg.position.y, lightCfg.position.z);
      bulb.renderOrder = 26;
      this.helpersGroup.add(bulb);

      if (isSelected) {
        const halo = new THREE.Mesh(
          new THREE.SphereGeometry(radius + 6, 16, 12),
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            wireframe: true,
            transparent: true,
            opacity: 0.8,
            depthTest: false,
          }),
        );
        halo.position.copy(bulb.position);
        halo.renderOrder = 26;
        this.helpersGroup.add(halo);
      }
    }
  }
}
