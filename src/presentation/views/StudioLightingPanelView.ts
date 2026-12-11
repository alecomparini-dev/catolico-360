import type {
  IStudioLightingPort,
  StudioLightingSnapshot,
} from '@application/dtos/StudioLightingDTO';
import type {
  LightingPresetId,
  PointLightTemplateKind,
} from '@domain/value-objects/LightingConfig';

const VALID_PRESETS: ReadonlySet<string> = new Set<Exclude<LightingPresetId, 'custom'>>([
  'sunlight',
  'indoor',
  'lamp',
  'church',
  'overcast',
  'night',
]);

const VALID_POINT_KINDS: ReadonlySet<string> = new Set<PointLightTemplateKind>([
  'lamp',
  'ceiling',
  'candle',
]);

export class StudioLightingPanelView {
  private port: IStudioLightingPort | null = null;
  private unsubscribe: (() => void) | null = null;
  private currentSelectedPointLightId: string | null = null;

  private readonly presetButtons: HTMLButtonElement[];
  private readonly addPointButtons: HTMLButtonElement[];
  private readonly helpersToggle: HTMLInputElement | null;
  private readonly resetBtn: HTMLButtonElement | null;

  // Directional light controls
  private readonly dirEnabledToggle: HTMLInputElement | null;
  private readonly dirColorInput: HTMLInputElement | null;
  private readonly dirIntensitySlider: HTMLInputElement | null;
  private readonly dirIntensityValue: HTMLElement | null;
  private readonly dirAzimuthSlider: HTMLInputElement | null;
  private readonly dirAzimuthValue: HTMLElement | null;
  private readonly dirElevationSlider: HTMLInputElement | null;
  private readonly dirElevationValue: HTMLElement | null;
  private readonly dirShadowSlider: HTMLInputElement | null;
  private readonly dirShadowValue: HTMLElement | null;

  // Hemisphere light controls
  private readonly hemiSkyColorInput: HTMLInputElement | null;
  private readonly hemiGroundColorInput: HTMLInputElement | null;
  private readonly hemiIntensitySlider: HTMLInputElement | null;
  private readonly hemiIntensityValue: HTMLElement | null;

  // Point lights (Abajur / Teto / Vela) controls
  private readonly pointSelect: HTMLSelectElement | null;
  private readonly pointRemoveBtn: HTMLButtonElement | null;
  private readonly pointInspectorEl: HTMLElement | null;
  private readonly pointEmptyHintEl: HTMLElement | null;
  private readonly pointNameInput: HTMLInputElement | null;
  private readonly pointEnabledToggle: HTMLInputElement | null;
  private readonly pointShadowToggle: HTMLInputElement | null;
  private readonly pointColorInput: HTMLInputElement | null;
  private readonly pointIntensitySlider: HTMLInputElement | null;
  private readonly pointIntensityValue: HTMLElement | null;
  private readonly pointDistanceSlider: HTMLInputElement | null;
  private readonly pointDistanceValue: HTMLElement | null;
  private readonly pointPosXSlider: HTMLInputElement | null;
  private readonly pointPosXValue: HTMLElement | null;
  private readonly pointPosYSlider: HTMLInputElement | null;
  private readonly pointPosYValue: HTMLElement | null;
  private readonly pointPosZSlider: HTMLInputElement | null;
  private readonly pointPosZValue: HTMLElement | null;

  constructor(private readonly doc: Document = document) {
    this.presetButtons = Array.from(
      this.doc.querySelectorAll<HTMLButtonElement>('[data-lighting-preset]'),
    );
    this.addPointButtons = Array.from(
      this.doc.querySelectorAll<HTMLButtonElement>('[data-lighting-add-point]'),
    );
    this.helpersToggle = this.doc.getElementById('lighting-helpers-toggle') as HTMLInputElement | null;
    this.resetBtn = this.doc.getElementById('lighting-reset-btn') as HTMLButtonElement | null;

    this.dirEnabledToggle = this.doc.getElementById('lighting-dir-enabled') as HTMLInputElement | null;
    this.dirColorInput = this.doc.getElementById('lighting-dir-color') as HTMLInputElement | null;
    this.dirIntensitySlider = this.doc.getElementById('lighting-dir-intensity') as HTMLInputElement | null;
    this.dirIntensityValue = this.doc.getElementById('lighting-dir-intensity-value');
    this.dirAzimuthSlider = this.doc.getElementById('lighting-dir-azimuth') as HTMLInputElement | null;
    this.dirAzimuthValue = this.doc.getElementById('lighting-dir-azimuth-value');
    this.dirElevationSlider = this.doc.getElementById('lighting-dir-elevation') as HTMLInputElement | null;
    this.dirElevationValue = this.doc.getElementById('lighting-dir-elevation-value');
    this.dirShadowSlider = this.doc.getElementById('lighting-shadow-opacity') as HTMLInputElement | null;
    this.dirShadowValue = this.doc.getElementById('lighting-shadow-opacity-value');

    this.hemiSkyColorInput = this.doc.getElementById('lighting-hemi-sky') as HTMLInputElement | null;
    this.hemiGroundColorInput = this.doc.getElementById('lighting-hemi-ground') as HTMLInputElement | null;
    this.hemiIntensitySlider = this.doc.getElementById('lighting-hemi-intensity') as HTMLInputElement | null;
    this.hemiIntensityValue = this.doc.getElementById('lighting-hemi-intensity-value');

    this.pointSelect = this.doc.getElementById('lighting-point-select') as HTMLSelectElement | null;
    this.pointRemoveBtn = this.doc.getElementById('lighting-point-remove-btn') as HTMLButtonElement | null;
    this.pointInspectorEl = this.doc.getElementById('lighting-point-inspector');
    this.pointEmptyHintEl = this.doc.getElementById('lighting-point-empty-hint');
    this.pointNameInput = this.doc.getElementById('lighting-point-name') as HTMLInputElement | null;
    this.pointEnabledToggle = this.doc.getElementById('lighting-point-enabled') as HTMLInputElement | null;
    this.pointShadowToggle = this.doc.getElementById('lighting-point-shadow') as HTMLInputElement | null;
    this.pointColorInput = this.doc.getElementById('lighting-point-color') as HTMLInputElement | null;
    this.pointIntensitySlider = this.doc.getElementById('lighting-point-intensity') as HTMLInputElement | null;
    this.pointIntensityValue = this.doc.getElementById('lighting-point-intensity-value');
    this.pointDistanceSlider = this.doc.getElementById('lighting-point-distance') as HTMLInputElement | null;
    this.pointDistanceValue = this.doc.getElementById('lighting-point-distance-value');
    this.pointPosXSlider = this.doc.getElementById('lighting-point-pos-x') as HTMLInputElement | null;
    this.pointPosXValue = this.doc.getElementById('lighting-point-pos-x-value');
    this.pointPosYSlider = this.doc.getElementById('lighting-point-pos-y') as HTMLInputElement | null;
    this.pointPosYValue = this.doc.getElementById('lighting-point-pos-y-value');
    this.pointPosZSlider = this.doc.getElementById('lighting-point-pos-z') as HTMLInputElement | null;
    this.pointPosZValue = this.doc.getElementById('lighting-point-pos-z-value');
  }

  bind(port: IStudioLightingPort): void {
    this.unsubscribe?.();
    this.port = port;

    for (const btn of this.presetButtons) {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        const presetId = btn.dataset.lightingPreset ?? '';
        if (VALID_PRESETS.has(presetId)) {
          this.port?.applyPreset(presetId as Exclude<LightingPresetId, 'custom'>);
        }
      });
    }

    for (const btn of this.addPointButtons) {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        const kind = btn.dataset.lightingAddPoint ?? 'lamp';
        if (VALID_POINT_KINDS.has(kind)) {
          this.port?.addPointLight(kind as PointLightTemplateKind);
        }
      });
    }

    this.helpersToggle?.addEventListener('change', () => {
      this.port?.setShowHelpers(Boolean(this.helpersToggle?.checked));
    });

    this.resetBtn?.addEventListener('click', (event) => {
      event.stopPropagation();
      this.port?.resetToDefault();
    });

    // Directional events
    this.dirEnabledToggle?.addEventListener('change', () => {
      this.port?.updateDirectional({ enabled: Boolean(this.dirEnabledToggle?.checked) });
    });
    this.dirColorInput?.addEventListener('input', () => {
      if (this.dirColorInput) {
        this.port?.updateDirectional({ color: this.dirColorInput.value });
      }
    });
    this.dirIntensitySlider?.addEventListener('input', () => {
      this.port?.updateDirectional({ intensity: Number(this.dirIntensitySlider?.value ?? 1.6) });
    });
    this.dirAzimuthSlider?.addEventListener('input', () => {
      this.port?.updateDirectional({ azimuthDeg: Number(this.dirAzimuthSlider?.value ?? 0) });
    });
    this.dirElevationSlider?.addEventListener('input', () => {
      this.port?.updateDirectional({ elevationDeg: Number(this.dirElevationSlider?.value ?? 60) });
    });
    this.dirShadowSlider?.addEventListener('input', () => {
      this.port?.updateDirectional({
        shadowOpacity: Number(this.dirShadowSlider?.value ?? 40) / 100,
      });
    });

    // Hemisphere events
    this.hemiSkyColorInput?.addEventListener('input', () => {
      if (this.hemiSkyColorInput) {
        this.port?.updateHemisphere({ skyColor: this.hemiSkyColorInput.value });
      }
    });
    this.hemiGroundColorInput?.addEventListener('input', () => {
      if (this.hemiGroundColorInput) {
        this.port?.updateHemisphere({ groundColor: this.hemiGroundColorInput.value });
      }
    });
    this.hemiIntensitySlider?.addEventListener('input', () => {
      this.port?.updateHemisphere({ intensity: Number(this.hemiIntensitySlider?.value ?? 1.5) });
    });

    // Point light events
    this.pointSelect?.addEventListener('change', () => {
      const value = this.pointSelect?.value ?? '';
      this.port?.selectPointLight(value || null);
    });
    this.pointRemoveBtn?.addEventListener('click', (event) => {
      event.stopPropagation();
      if (this.currentSelectedPointLightId) {
        this.port?.removePointLight(this.currentSelectedPointLightId);
      }
    });
    this.pointNameInput?.addEventListener('change', () => {
      if (this.currentSelectedPointLightId && this.pointNameInput) {
        const trimmed = this.pointNameInput.value.trim();
        if (trimmed) {
          this.port?.updatePointLight(this.currentSelectedPointLightId, { name: trimmed });
        }
      }
    });
    this.pointEnabledToggle?.addEventListener('change', () => {
      if (this.currentSelectedPointLightId) {
        this.port?.updatePointLight(this.currentSelectedPointLightId, {
          enabled: Boolean(this.pointEnabledToggle?.checked),
        });
      }
    });
    this.pointShadowToggle?.addEventListener('change', () => {
      if (this.currentSelectedPointLightId) {
        this.port?.updatePointLight(this.currentSelectedPointLightId, {
          castShadow: Boolean(this.pointShadowToggle?.checked),
        });
      }
    });
    this.pointColorInput?.addEventListener('input', () => {
      if (this.currentSelectedPointLightId && this.pointColorInput) {
        this.port?.updatePointLight(this.currentSelectedPointLightId, {
          color: this.pointColorInput.value,
        });
      }
    });
    this.pointIntensitySlider?.addEventListener('input', () => {
      if (this.currentSelectedPointLightId) {
        this.port?.updatePointLight(this.currentSelectedPointLightId, {
          intensity: Number(this.pointIntensitySlider?.value ?? 2.5),
        });
      }
    });
    this.pointDistanceSlider?.addEventListener('input', () => {
      if (this.currentSelectedPointLightId) {
        this.port?.updatePointLight(this.currentSelectedPointLightId, {
          distance: Number(this.pointDistanceSlider?.value ?? 450),
        });
      }
    });
    this.pointPosXSlider?.addEventListener('input', () => {
      if (this.currentSelectedPointLightId) {
        this.port?.updatePointLight(this.currentSelectedPointLightId, {
          position: { x: Number(this.pointPosXSlider?.value ?? 0) },
        });
      }
    });
    this.pointPosYSlider?.addEventListener('input', () => {
      if (this.currentSelectedPointLightId) {
        this.port?.updatePointLight(this.currentSelectedPointLightId, {
          position: { y: Number(this.pointPosYSlider?.value ?? 0) },
        });
      }
    });
    this.pointPosZSlider?.addEventListener('input', () => {
      if (this.currentSelectedPointLightId) {
        this.port?.updatePointLight(this.currentSelectedPointLightId, {
          position: { z: Number(this.pointPosZSlider?.value ?? 0) },
        });
      }
    });

    this.unsubscribe = port.subscribe((snapshot) => this.render(snapshot));
  }

  private render(snapshot: StudioLightingSnapshot): void {
    const { config, directionalSpherical, selectedPointLightId, showHelpers } = snapshot;
    this.currentSelectedPointLightId = selectedPointLightId;

    for (const btn of this.presetButtons) {
      const isSelected = btn.dataset.lightingPreset === config.presetId;
      btn.classList.toggle('is-active', isSelected);
      btn.setAttribute('aria-pressed', String(isSelected));
    }

    if (this.helpersToggle) {
      this.helpersToggle.checked = showHelpers;
    }

    // Directional
    if (this.dirEnabledToggle) {
      this.dirEnabledToggle.checked = config.directional.enabled !== false;
    }
    if (this.dirColorInput) {
      this.dirColorInput.value = config.directional.color;
    }
    if (this.dirIntensitySlider) {
      this.dirIntensitySlider.value = String(config.directional.intensity);
    }
    if (this.dirIntensityValue) {
      this.dirIntensityValue.textContent = config.directional.intensity.toFixed(2);
    }
    if (this.dirAzimuthSlider) {
      this.dirAzimuthSlider.value = String(Math.round(directionalSpherical.azimuthDeg));
    }
    if (this.dirAzimuthValue) {
      this.dirAzimuthValue.textContent = `${Math.round(directionalSpherical.azimuthDeg)}°`;
    }
    if (this.dirElevationSlider) {
      this.dirElevationSlider.value = String(Math.round(directionalSpherical.elevationDeg));
    }
    if (this.dirElevationValue) {
      this.dirElevationValue.textContent = `${Math.round(directionalSpherical.elevationDeg)}°`;
    }
    const shadowPct = Math.round(config.directional.shadowOpacity * 100);
    if (this.dirShadowSlider) {
      this.dirShadowSlider.value = String(shadowPct);
    }
    if (this.dirShadowValue) {
      this.dirShadowValue.textContent = `${shadowPct}%`;
    }

    // Hemisphere
    if (this.hemiSkyColorInput) {
      this.hemiSkyColorInput.value = config.hemisphere.skyColor;
    }
    if (this.hemiGroundColorInput) {
      this.hemiGroundColorInput.value = config.hemisphere.groundColor;
    }
    if (this.hemiIntensitySlider) {
      this.hemiIntensitySlider.value = String(config.hemisphere.intensity);
    }
    if (this.hemiIntensityValue) {
      this.hemiIntensityValue.textContent = config.hemisphere.intensity.toFixed(2);
    }

    // Point lights
    const pointLights = config.pointLights ?? [];
    if (this.pointSelect) {
      this.pointSelect.innerHTML = '';
      if (pointLights.length === 0) {
        const opt = this.doc.createElement('option');
        opt.value = '';
        opt.textContent = 'Nenhum ponto de luz';
        this.pointSelect.appendChild(opt);
        this.pointSelect.disabled = true;
      } else {
        this.pointSelect.disabled = false;
        for (const light of pointLights) {
          const opt = this.doc.createElement('option');
          opt.value = light.id;
          opt.textContent = `${light.enabled ? '●' : '○'} ${light.name}`;
          opt.selected = light.id === selectedPointLightId;
          this.pointSelect.appendChild(opt);
        }
      }
    }

    const selectedLight =
      pointLights.find((light) => light.id === selectedPointLightId) ?? null;

    if (this.pointRemoveBtn) {
      this.pointRemoveBtn.disabled = !selectedLight;
    }
    if (this.pointInspectorEl) {
      this.pointInspectorEl.hidden = !selectedLight;
    }
    if (this.pointEmptyHintEl) {
      this.pointEmptyHintEl.hidden = Boolean(selectedLight);
    }

    if (selectedLight) {
      if (this.pointNameInput && this.doc.activeElement !== this.pointNameInput) {
        this.pointNameInput.value = selectedLight.name;
      }
      if (this.pointEnabledToggle) {
        this.pointEnabledToggle.checked = selectedLight.enabled;
      }
      if (this.pointShadowToggle) {
        this.pointShadowToggle.checked = Boolean(selectedLight.castShadow);
      }
      if (this.pointColorInput) {
        this.pointColorInput.value = selectedLight.color;
      }
      if (this.pointIntensitySlider) {
        this.pointIntensitySlider.value = String(selectedLight.intensity);
      }
      if (this.pointIntensityValue) {
        this.pointIntensityValue.textContent = selectedLight.intensity.toFixed(2);
      }
      if (this.pointDistanceSlider) {
        this.pointDistanceSlider.value = String(Math.round(selectedLight.distance));
      }
      if (this.pointDistanceValue) {
        this.pointDistanceValue.textContent = `${Math.round(selectedLight.distance)}`;
      }
      if (this.pointPosXSlider) {
        this.pointPosXSlider.value = String(Math.round(selectedLight.position.x));
      }
      if (this.pointPosXValue) {
        this.pointPosXValue.textContent = `${Math.round(selectedLight.position.x)}`;
      }
      if (this.pointPosYSlider) {
        this.pointPosYSlider.value = String(Math.round(selectedLight.position.y));
      }
      if (this.pointPosYValue) {
        this.pointPosYValue.textContent = `${Math.round(selectedLight.position.y)}`;
      }
      if (this.pointPosZSlider) {
        this.pointPosZSlider.value = String(Math.round(selectedLight.position.z));
      }
      if (this.pointPosZValue) {
        this.pointPosZValue.textContent = `${Math.round(selectedLight.position.z)}`;
      }
    }
  }
}
