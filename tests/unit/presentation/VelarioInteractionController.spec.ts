import { describe, expect, it, vi } from 'vitest';
import type { IVotiveStandRuntimePort, VotiveStandSnapshotDTO } from '@application/dtos/VotiveStandDTO';
import type { ISceneRuntimePort } from '@application/ports/ISceneRuntimePort';
import type { AdvanceVotiveCandlesTimeUseCase } from '@application/use-cases/velario/AdvanceVotiveCandlesTimeUseCase';
import type { LightVotiveCandleUseCase } from '@application/use-cases/velario/LightVotiveCandleUseCase';
import type { ResetVotiveStandUseCase } from '@application/use-cases/velario/ResetVotiveStandUseCase';
import type { SetVotiveSimulationSpeedUseCase } from '@application/use-cases/velario/SetVotiveSimulationSpeedUseCase';
import {
  INTERACTION_KIND_VELARIO_DIGITAL,
  type InteractiveObjectArrivalEvent,
  type InteractiveObjectLeaveEvent,
} from '@domain/entities/InteractiveObject';
import { VelarioInteractionController } from '@presentation/controllers/VelarioInteractionController';
import type { VelarioInteractionView } from '@presentation/views/VelarioInteractionView';

function createSnapshot(standId: string): VotiveStandSnapshotDTO {
  return {
    environmentId: 'env-1',
    standId,
    standName: 'Velário Central',
    rows: 4,
    columns: 6,
    timeScale: 1,
    virtualClockMs: 0,
    litCount: 0,
    availableCount: 24,
    expiredCount: 0,
    localLitCount: 0,
    candles: [],
  };
}

describe('VelarioInteractionController', () => {
  it('opens on velario arrival and closes when avatar leaves that velario', () => {
    let arriveListener: ((event: InteractiveObjectArrivalEvent) => void) | null = null;
    let leaveListener: ((event: InteractiveObjectLeaveEvent) => void) | null = null;
    let openState = false;

    const votivePort: IVotiveStandRuntimePort = {
      getEnvironmentId: () => 'env-1',
      getStandName: () => 'Velário Central',
      getStandSnapshot: (standId) => createSnapshot(standId),
      subscribe: () => () => {},
      onCandlePickedIn3D: () => () => {},
      setHighlightedCandleSlot: vi.fn(),
      syncStandState: vi.fn(),
    };

    const sceneRuntime: ISceneRuntimePort = {
      start: vi.fn(),
      getVotiveStandPort: () => votivePort,
      onInteractionArrive: (cb) => {
        arriveListener = cb;
        return () => {
          arriveListener = null;
        };
      },
      onInteractionLeave: (cb) => {
        leaveListener = cb;
        return () => {
          leaveListener = null;
        };
      },
    };

    const view = {
      bind: vi.fn(),
      open: vi.fn(() => {
        openState = true;
      }),
      close: vi.fn(() => {
        openState = false;
      }),
      isOpen: vi.fn(() => openState),
      getSelectedSlotIndex: vi.fn(() => null),
      setSelectedSlotIndex: vi.fn(),
      renderSnapshot: vi.fn(),
      showFeedback: vi.fn(),
      hideFeedback: vi.fn(),
    } as unknown as VelarioInteractionView;

    const controller = new VelarioInteractionController({
      view,
      sceneRuntime,
      lightCandleUseCase: {} as LightVotiveCandleUseCase,
      advanceTimeUseCase: {} as AdvanceVotiveCandlesTimeUseCase,
      setSimulationSpeedUseCase: {} as SetVotiveSimulationSpeedUseCase,
      resetStandUseCase: {} as ResetVotiveStandUseCase,
    });

    controller.init();

    // Arrive at velario-1 -> opens menu
    arriveListener!({
      objectId: 'velario-1',
      objectName: 'Velário Central',
      interactionKind: INTERACTION_KIND_VELARIO_DIGITAL,
      approachPoint: { x: 0, y: 0, z: 0 },
      objectCenter: { x: 0, y: 0, z: -100 },
    });
    expect(view.open).toHaveBeenCalledTimes(1);
    expect(openState).toBe(true);

    // Leave event for a different object or different kind -> stays open
    leaveListener!({
      objectId: 'velario-2',
      objectName: 'Outro Velário',
      interactionKind: INTERACTION_KIND_VELARIO_DIGITAL,
    });
    leaveListener!({
      objectId: 'velario-1',
      objectName: 'Velário Central',
      interactionKind: 'generic',
    });
    expect(view.close).not.toHaveBeenCalled();
    expect(openState).toBe(true);

    // Leave event for velario-1 -> closes menu & clears candle highlight
    leaveListener!({
      objectId: 'velario-1',
      objectName: 'Velário Central',
      interactionKind: INTERACTION_KIND_VELARIO_DIGITAL,
    });
    expect(view.close).toHaveBeenCalledTimes(1);
    expect(openState).toBe(false);
    expect(votivePort.setHighlightedCandleSlot).toHaveBeenLastCalledWith('velario-1', null);

    controller.dispose();
    expect(arriveListener).toBeNull();
    expect(leaveListener).toBeNull();
  });
});
