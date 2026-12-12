import * as THREE from 'three';
import {
  buildVotiveStandSnapshotDTO,
  type IVotiveStandRuntimePort,
  type VotiveCandle3DClickEvent,
  type VotiveStandSnapshotDTO,
} from '@application/dtos/VotiveStandDTO';
import type { IVotiveStandRepositoryPort } from '@application/ports/IVotiveStandRepositoryPort';
import { AdvanceVotiveCandlesTimeUseCase } from '@application/use-cases/velario/AdvanceVotiveCandlesTimeUseCase';
import {
  DEFAULT_VELARIO_BOX_DIMENSIONS,
  INTERACTION_KIND_VELARIO_DIGITAL,
  type InteractiveObjectConfig,
} from '@domain/entities/InteractiveObject';
import type { VotiveStandState } from '@domain/entities/VotiveCandleStand';
import { computeAllCandleMetrics } from '@domain/services/VotiveCandleLifecycleService';
import {
  buildCatholicVelarioInstance,
  computeVelarioScaleFactors,
  updateCandleVisualSlot,
  type VelarioVisualInstance,
} from '@infrastructure/three/velario/VelarioMeshBuilder';

const DEG_TO_RAD = Math.PI / 180;
const UI_TICK_BROADCAST_INTERVAL_SEC = 0.25;

interface ManagedVelarioEntry {
  config: InteractiveObjectConfig;
  visual: VelarioVisualInstance;
  state: VotiveStandState;
}

export interface VelarioRuntimeManagerDeps {
  readonly scene: THREE.Scene;
  readonly repository: IVotiveStandRepositoryPort;
  readonly advanceTimeUseCase?: AdvanceVotiveCandlesTimeUseCase;
}

export class VelarioRuntimeManager implements IVotiveStandRuntimePort {
  private readonly scene: THREE.Scene;
  private readonly repository: IVotiveStandRepositoryPort;
  private readonly advanceTimeUseCase: AdvanceVotiveCandlesTimeUseCase;
  private readonly rootGroup = new THREE.Group();
  private readonly entries = new Map<string, ManagedVelarioEntry>();
  private readonly snapshotListeners = new Set<(snapshot: VotiveStandSnapshotDTO) => void>();
  private readonly candlePickListeners = new Set<(event: VotiveCandle3DClickEvent) => void>();

  private environmentId = 'default';
  private elapsedSec = 0;
  private uiBroadcastAccumSec = 0;
  private highlightedStandId: string | null = null;
  private highlightedSlotIndex: number | null = null;
  private hoveredStandId: string | null = null;
  private hoveredSlotIndex: number | null = null;

  constructor(deps: VelarioRuntimeManagerDeps) {
    this.scene = deps.scene;
    this.repository = deps.repository;
    this.advanceTimeUseCase =
      deps.advanceTimeUseCase ?? new AdvanceVotiveCandlesTimeUseCase(deps.repository);

    this.rootGroup.name = 'CatholicVelarios3DGroup';
    this.scene.add(this.rootGroup);
  }

  setEnvironmentId(environmentId: string): void {
    const nextEnv = environmentId.trim() || 'default';
    if (this.environmentId === nextEnv) return;
    this.environmentId = nextEnv;
    this.clearAllVisuals();
  }

  getEnvironmentId(): string {
    return this.environmentId;
  }

  hasVelarioVisual(objectId: string): boolean {
    return this.entries.has(objectId);
  }

  getStandName(standId: string): string {
    return this.entries.get(standId)?.config.name ?? 'Velário Digital';
  }

  syncFromInteractiveObjects(objects: readonly InteractiveObjectConfig[]): void {
    const activeVelarios = objects.filter(
      (obj) => obj.interactionKind === INTERACTION_KIND_VELARIO_DIGITAL,
    );
    const nextIds = new Set(activeVelarios.map((o) => o.id));

    // Remove deleted or changed-kind objects
    for (const [existingId, entry] of this.entries.entries()) {
      if (!nextIds.has(existingId)) {
        this.rootGroup.remove(entry.visual.root);
        entry.visual.dispose();
        this.entries.delete(existingId);
      }
    }

    // Create or update active 3D Velários
    for (const cfg of activeVelarios) {
      let entry = this.entries.get(cfg.id);
      if (!entry) {
        const visual = buildCatholicVelarioInstance(cfg.id);
        this.rootGroup.add(visual.root);
        const state = this.repository.loadStandState(this.environmentId, cfg.id);
        entry = { config: cfg, visual, state };
        this.entries.set(cfg.id, entry);
      } else {
        entry.config = cfg;
      }

      this.applyTransformToVisual(cfg, entry.visual);
      this.refreshVisualCandles(entry);
    }
  }

  update(deltaSeconds: number): void {
    if (this.entries.size === 0) return;
    const dt = Math.max(0.001, Math.min(0.25, deltaSeconds));
    this.elapsedSec += dt;
    this.uiBroadcastAccumSec += dt;

    const shouldTickUi = this.uiBroadcastAccumSec >= UI_TICK_BROADCAST_INTERVAL_SEC;
    if (shouldTickUi) {
      this.uiBroadcastAccumSec = 0;
    }

    for (const entry of this.entries.values()) {
      const prevState = entry.state;
      const step = this.advanceTimeUseCase.advanceByFrameDelta(
        this.environmentId,
        prevState,
        dt,
        true,
      );
      entry.state = step.state;

      this.refreshVisualCandles(entry);

      if (
        this.snapshotListeners.size > 0 &&
        (step.newlyExpiredSlots.length > 0 || (shouldTickUi && step.hasActiveLitCandles))
      ) {
        this.emitSnapshotForEntry(entry);
      }
    }
  }

  /**
   * Checks whether a ray hits an individual 3D candle inside any visible Velário.
   */
  pickCandleIn3D(raycaster: THREE.Raycaster): VotiveCandle3DClickEvent | null {
    const hitMeshes: THREE.Mesh[] = [];
    for (const entry of this.entries.values()) {
      if (!entry.config.visible || !entry.config.enabled) continue;
      hitMeshes.push(...entry.visual.candleHitMeshes);
    }
    if (hitMeshes.length === 0) return null;

    const hits = raycaster.intersectObjects(hitMeshes, false);
    if (hits.length === 0) return null;

    const data = hits[0].object.userData as {
      velarioStandId?: string;
      velarioSlotIndex?: number;
    };
    if (typeof data.velarioStandId !== 'string' || typeof data.velarioSlotIndex !== 'number') {
      return null;
    }

    const entry = this.entries.get(data.velarioStandId);
    if (!entry) return null;

    return {
      standId: data.velarioStandId,
      standName: entry.config.name,
      slotIndex: data.velarioSlotIndex,
    };
  }

  setHoveredCandleFromRay(raycaster: THREE.Raycaster): boolean {
    const picked = this.pickCandleIn3D(raycaster);
    this.hoveredStandId = picked ? picked.standId : null;
    this.hoveredSlotIndex = picked ? picked.slotIndex : null;
    return picked !== null;
  }

  emitCandlePickedIn3D(event: VotiveCandle3DClickEvent): void {
    this.setHighlightedCandleSlot(event.standId, event.slotIndex);
    for (const listener of this.candlePickListeners) {
      listener(event);
    }
  }

  // ---- IVotiveStandRuntimePort implementation ----

  getStandSnapshot(standId: string): VotiveStandSnapshotDTO | null {
    const entry = this.entries.get(standId);
    if (!entry) return null;
    return buildVotiveStandSnapshotDTO(this.environmentId, entry.config.name, entry.state);
  }

  subscribe(listener: (snapshot: VotiveStandSnapshotDTO) => void): () => void {
    this.snapshotListeners.add(listener);
    return () => {
      this.snapshotListeners.delete(listener);
    };
  }

  onCandlePickedIn3D(listener: (event: VotiveCandle3DClickEvent) => void): () => void {
    this.candlePickListeners.add(listener);
    return () => {
      this.candlePickListeners.delete(listener);
    };
  }

  setHighlightedCandleSlot(standId: string | null, slotIndex: number | null): void {
    this.highlightedStandId = standId;
    this.highlightedSlotIndex = slotIndex;
    if (standId) {
      const entry = this.entries.get(standId);
      if (entry) {
        this.refreshVisualCandles(entry);
      }
    }
  }

  syncStandState(standId: string, state: VotiveStandState): void {
    const entry = this.entries.get(standId);
    if (!entry) return;
    entry.state = state;
    this.refreshVisualCandles(entry);
    this.emitSnapshotForEntry(entry);
  }

  dispose(): void {
    this.clearAllVisuals();
    this.scene.remove(this.rootGroup);
    this.snapshotListeners.clear();
    this.candlePickListeners.clear();
  }

  // ---- Internal visual sync helpers ----

  private applyTransformToVisual(
    cfg: InteractiveObjectConfig,
    visual: VelarioVisualInstance,
  ): void {
    const { position, rotation, scale, pivot } = cfg.transform;
    visual.root.visible = cfg.visible;
    visual.root.position.set(position.x, position.y, position.z);
    visual.root.rotation.set(
      rotation.pitch * DEG_TO_RAD,
      rotation.yaw * DEG_TO_RAD,
      rotation.roll * DEG_TO_RAD,
      'YXZ',
    );
    visual.root.scale.set(scale.x, scale.y, scale.z);

    let w: number = DEFAULT_VELARIO_BOX_DIMENSIONS.width;
    let h: number = DEFAULT_VELARIO_BOX_DIMENSIONS.height;
    let d: number = DEFAULT_VELARIO_BOX_DIMENSIONS.depth;
    if (cfg.geometry.kind === 'box' || cfg.geometry.kind === 'wedge') {
      w = cfg.geometry.width;
      h = cfg.geometry.height;
      d = cfg.geometry.depth;
    }

    const dimScale = computeVelarioScaleFactors(w, h, d);
    visual.scaleContainer.scale.copy(dimScale);

    if (pivot === 'center') {
      visual.scaleContainer.position.set(0, -h * 0.5, 0);
    } else if (pivot === 'front') {
      visual.scaleContainer.position.set(0, 0, -d * 0.5);
    } else {
      visual.scaleContainer.position.set(0, 0, 0);
    }
  }

  private refreshVisualCandles(entry: ManagedVelarioEntry): void {
    const metrics = computeAllCandleMetrics(entry.state);
    let litEnergySum = 0;

    for (let i = 0; i < entry.visual.candles.length; i++) {
      const handle = entry.visual.candles[i];
      const m = metrics[i];
      if (!m) continue;

      const isSelected =
        this.highlightedStandId === entry.config.id && this.highlightedSlotIndex === i;
      const isHovered =
        this.hoveredStandId === entry.config.id && this.hoveredSlotIndex === i;

      updateCandleVisualSlot(handle, {
        status: m.status,
        remainingRatio: m.remainingRatio,
        elapsedTimeSec: this.elapsedSec,
        isHighlighted: isSelected || isHovered,
      });

      if (m.isLit) {
        litEnergySum += 0.4 + 0.6 * m.remainingRatio;
      }
    }

    // Dynamic warm sanctuary glow proportional to active burning candles
    const totalSlots = Math.max(1, entry.visual.candles.length);
    const normalizedGlow = Math.min(1, litEnergySum / (totalSlots * 0.45));
    const flickerPulse = 0.94 + 0.06 * Math.sin(this.elapsedSec * 6.4);
    const lightIntensity = normalizedGlow * 28 * flickerPulse;

    entry.visual.warmLightFront.intensity = lightIntensity;
    entry.visual.warmLightBack.intensity = lightIntensity * 0.85;
  }

  private emitSnapshotForEntry(entry: ManagedVelarioEntry): void {
    const snapshot = buildVotiveStandSnapshotDTO(
      this.environmentId,
      entry.config.name,
      entry.state,
    );
    for (const listener of this.snapshotListeners) {
      listener(snapshot);
    }
  }

  private clearAllVisuals(): void {
    for (const entry of this.entries.values()) {
      this.rootGroup.remove(entry.visual.root);
      entry.visual.dispose();
    }
    this.entries.clear();
  }
}
