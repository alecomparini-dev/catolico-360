import type { IVotiveStandRuntimePort } from '@application/dtos/VotiveStandDTO';
import type { ISceneRuntimePort } from '@application/ports/ISceneRuntimePort';
import type { AdvanceVotiveCandlesTimeUseCase } from '@application/use-cases/velario/AdvanceVotiveCandlesTimeUseCase';
import type { LightVotiveCandleUseCase } from '@application/use-cases/velario/LightVotiveCandleUseCase';
import type { ResetVotiveStandUseCase } from '@application/use-cases/velario/ResetVotiveStandUseCase';
import type { SetVotiveSimulationSpeedUseCase } from '@application/use-cases/velario/SetVotiveSimulationSpeedUseCase';
import { INTERACTION_KIND_VELARIO_DIGITAL } from '@domain/entities/InteractiveObject';
import { LOCAL_DEVOTEE_OWNER_ID } from '@domain/entities/VotiveCandleStand';
import type { VelarioInteractionView } from '@presentation/views/VelarioInteractionView';

export interface VelarioInteractionControllerDeps {
  readonly view: VelarioInteractionView;
  readonly sceneRuntime: ISceneRuntimePort;
  readonly lightCandleUseCase: LightVotiveCandleUseCase;
  readonly advanceTimeUseCase: AdvanceVotiveCandlesTimeUseCase;
  readonly setSimulationSpeedUseCase: SetVotiveSimulationSpeedUseCase;
  readonly resetStandUseCase: ResetVotiveStandUseCase;
}

export class VelarioInteractionController {
  private activeStandId: string | null = null;
  private unsubscribeSnapshots: (() => void) | null = null;
  private unsubscribe3DPicks: (() => void) | null = null;
  private unsubscribeArrival: (() => void) | null = null;
  private unsubscribeLeave: (() => void) | null = null;

  constructor(private readonly deps: VelarioInteractionControllerDeps) {}

  init(): void {
    const runtimePort = this.getVotivePort();

    this.deps.view.bind({
      onClose: () => {
        this.close();
      },
      onSelectSlot: (slotIndex) => {
        if (!this.activeStandId) return;
        this.getVotivePort()?.setHighlightedCandleSlot(this.activeStandId, slotIndex);
      },
      onSelectDuration: () => {
        this.deps.view.hideFeedback();
      },
      onLightCandle: ({ slotIndex, durationDays, ownerName, intention }) => {
        this.handleLightCandle(slotIndex, durationDays, ownerName, intention);
      },
      onChangeTimeScale: (timeScale) => {
        this.handleChangeTimeScale(timeScale);
      },
      onJumpDays: (days) => {
        this.handleJumpDays(days);
      },
      onJumpHours: (hours) => {
        this.handleJumpHours(hours);
      },
      onResetEmpty: () => {
        this.handleReset(false);
      },
      onResetCommunity: () => {
        this.handleReset(true);
      },
    });

    if (this.deps.sceneRuntime.onInteractionArrive) {
      this.unsubscribeArrival = this.deps.sceneRuntime.onInteractionArrive((event) => {
        if (event.interactionKind !== INTERACTION_KIND_VELARIO_DIGITAL) {
          return;
        }
        this.openForStand(event.objectId, null);
      });
    }

    if (this.deps.sceneRuntime.onInteractionLeave) {
      this.unsubscribeLeave = this.deps.sceneRuntime.onInteractionLeave((event) => {
        if (event.interactionKind !== INTERACTION_KIND_VELARIO_DIGITAL) {
          return;
        }
        if (this.activeStandId === event.objectId) {
          this.close();
        }
      });
    }

    if (runtimePort) {
      this.attachRuntimePortListeners(runtimePort);
    }
  }

  close(): void {
    const prevStand = this.activeStandId;
    this.activeStandId = null;
    this.deps.view.close();
    this.getVotivePort()?.setHighlightedCandleSlot(prevStand, null);
  }

  dispose(): void {
    this.unsubscribeSnapshots?.();
    this.unsubscribe3DPicks?.();
    this.unsubscribeArrival?.();
    this.unsubscribeLeave?.();
  }

  private getVotivePort(): IVotiveStandRuntimePort | null {
    return this.deps.sceneRuntime.getVotiveStandPort?.() ?? null;
  }

  private attachRuntimePortListeners(port: IVotiveStandRuntimePort): void {
    this.unsubscribeSnapshots = port.subscribe((snapshot) => {
      if (snapshot.standId === this.activeStandId && this.deps.view.isOpen()) {
        this.deps.view.renderSnapshot(snapshot);
      }
    });

    this.unsubscribe3DPicks = port.onCandlePickedIn3D((event) => {
      this.openForStand(event.standId, event.slotIndex);
    });
  }

  private openForStand(standId: string, preferredSlotIndex: number | null): void {
    const port = this.getVotivePort();
    if (!port) return;

    const snapshot = port.getStandSnapshot(standId);
    if (!snapshot) return;

    this.activeStandId = standId;
    this.deps.view.open(snapshot, preferredSlotIndex);
    port.setHighlightedCandleSlot(standId, this.deps.view.getSelectedSlotIndex());
  }

  private handleLightCandle(
    slotIndex: number | null,
    durationDays: 1 | 2 | 3 | 7,
    ownerName: string,
    intention: string,
  ): void {
    const port = this.getVotivePort();
    if (!port || !this.activeStandId) return;

    const currentSnapshot = port.getStandSnapshot(this.activeStandId);
    let targetSlot = slotIndex;
    if (
      currentSnapshot &&
      targetSlot !== null &&
      currentSnapshot.candles[targetSlot] &&
      currentSnapshot.candles[targetSlot].isLit
    ) {
      // If user had a lit candle selected and clicked "Acender Nova Vela em Espaço Livre", auto-pick free slot
      targetSlot = null;
    }

    const result = this.deps.lightCandleUseCase.execute({
      environmentId: port.getEnvironmentId(),
      standId: this.activeStandId,
      slotIndex: targetSlot,
      durationDays,
      ownerId: LOCAL_DEVOTEE_OWNER_ID,
      ownerName,
      intention,
    });

    if (!result.ok) {
      this.deps.view.showFeedback(result.error.message, 'error');
      return;
    }

    this.deps.view.setSelectedSlotIndex(result.value.litSlotIndex);
    port.setHighlightedCandleSlot(this.activeStandId, result.value.litSlotIndex);
    port.syncStandState(this.activeStandId, result.value.state);
    this.deps.view.showFeedback(
      `Vela #${result.value.litSlotIndex + 1} acesa por ${
        durationDays === 1 ? '1 dia' : `${durationDays} dias`
      } de oração!`,
      'success',
    );
  }

  private handleChangeTimeScale(timeScale: number): void {
    const port = this.getVotivePort();
    if (!port || !this.activeStandId) return;
    const nextState = this.deps.setSimulationSpeedUseCase.execute(
      port.getEnvironmentId(),
      this.activeStandId,
      timeScale,
    );
    port.syncStandState(this.activeStandId, nextState);
  }

  private handleJumpDays(days: number): void {
    const port = this.getVotivePort();
    if (!port || !this.activeStandId) return;
    const out = this.deps.advanceTimeUseCase.simulateJumpDays(
      port.getEnvironmentId(),
      this.activeStandId,
      days,
    );
    port.syncStandState(this.activeStandId, out.state);
    const expiredCount = out.newlyExpiredSlots.length;
    const msg =
      expiredCount > 0
        ? `Avançado +${days}d: ${expiredCount} vela(s) concluíram seu ciclo e se apagaram.`
        : `Simulação avançada em +${days} ${days === 1 ? 'dia' : 'dias'}.`;
    this.deps.view.showFeedback(msg, 'success');
  }

  private handleJumpHours(hours: number): void {
    const port = this.getVotivePort();
    if (!port || !this.activeStandId) return;
    const out = this.deps.advanceTimeUseCase.simulateJumpHours(
      port.getEnvironmentId(),
      this.activeStandId,
      hours,
    );
    port.syncStandState(this.activeStandId, out.state);
    this.deps.view.showFeedback(`Simulação avançada em +${hours}h.`, 'success');
  }

  private handleReset(seedCommunityCandles: boolean): void {
    const port = this.getVotivePort();
    if (!port || !this.activeStandId) return;
    const nextState = this.deps.resetStandUseCase.execute(
      port.getEnvironmentId(),
      this.activeStandId,
      { seedCommunityCandles },
    );
    port.syncStandState(this.activeStandId, nextState);
    this.deps.view.showFeedback(
      seedCommunityCandles
        ? 'Velário restaurado com velas comunitárias da paróquia.'
        : 'Todas as 24 velas foram repostas e estão prontas para acender.',
      'success',
    );
  }
}
