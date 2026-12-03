import { headingDistance } from './Tour.ts';

export type WalkPhase = 'idle' | 'loading' | 'aligning' | 'walking';
export type TransitionStyle = 'corridor' | 'zoom';

export const CAMERA_HEIGHT = 1.66;
export const AVATAR_IDLE_DISTANCE = 1.08;
export const AVATAR_LATERAL_OFFSET = -0.20;
export const BASE_WALK_SECONDS = 2.55;

export interface CorridorSample {
  act: 1 | 2 | 3;
  blend: number;
  zOffsetA: number;
  zOffsetB: number;
  fovDelta: number;
  peripheralBlur: number;
  bobX: number;
  bobY: number;
  avatarDistance: number;
  avatarWalkWeight: number;
  stridePhase: number;
}

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function smoothstep(value: number): number {
  const x = clamp01(value);
  return x * x * (3 - 2 * x);
}

export function smootherstep(value: number): number {
  const x = clamp01(value);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function shortestAngle(from: number, to: number): number {
  return ((to - from + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
}

/** Alinhamento quase imediato quando a câmera já aponta para o corredor; suave quando está na borda do cone. */
export function computeAlignDuration(yawDeltaRadians: number, pitchDeltaRadians: number): number {
  const maxAngle = Math.hypot(yawDeltaRadians, pitchDeltaRadians);
  const ratio = clamp01(maxAngle / (45 * Math.PI / 180));
  return 0.08 + 0.32 * ratio;
}

/** Troca o corredor de espera do avatar apenas quando tanto a posição antiga quanto a nova estão fora de quadro (>88°). */
export function shouldSwapAvatarHeading(
  cameraHeading: number,
  currentAvatarHeading: number,
  candidateHeading: number,
): boolean {
  if (currentAvatarHeading === candidateHeading) return false;
  return headingDistance(cameraHeading, currentAvatarHeading) > 88
    && headingDistance(cameraHeading, candidateHeading) < headingDistance(cameraHeading, currentAvatarHeading);
}

/**
 * Coreografia espacial em 3 atos usando apenas os cubemaps de origem e destino:
 * - Ato 1 (0.00..0.36): impulso em P0 com chão 3D correndo sob o avatar.
 * - Ato 2 (0.36..0.66): passagem cinematográfica P0 → P1 no pico da passada (match-on-action).
 * - Ato 3 (0.66..1.00): desaceleração no espaço 3D de P1 até encaixar sem distorção no centro (z = 0).
 */
export function sampleCorridorWalk(progress: number, style: TransitionStyle = 'corridor'): CorridorSample {
  const u = clamp01(progress);
  const act: 1 | 2 | 3 = u < 0.36 ? 1 : u < 0.66 ? 2 : 3;

  const blend = smootherstep((u - 0.36) / 0.30);
  const envelope = smoothstep(u / 0.22) * (1 - smoothstep((u - 0.76) / 0.24));

  // Em P0 a câmera avança até -2,85 m; em P1 entra recuada (+2,15 m) e pousa exatamente em 0,0 m.
  const pushCurve = u * u * (2 - u);
  const arrivalCurve = 1 - Math.pow(1 - clamp01((u - 0.34) / 0.66), 2.4);
  const use3d = style === 'corridor' ? 1 : 0;
  const zOffsetA = (-2.85 * pushCurve * use3d) || 0;
  const zOffsetB = (2.15 * (1 - arrivalCurve) * use3d) || 0;

  // No modo corredor o fechamento de FOV é sutil (-10°); no modo zoom puro é pronunciado (-26°) para comparação.
  const maxZoom = style === 'corridor' ? -10 : -26;
  const fovDelta = (maxZoom * envelope) || 0;

  // Desfoque periférico sutil apenas durante o Ato 2 (passagem entre panoramas).
  const portalWindow = (u - 0.33) / 0.36;
  const peripheralBlur = portalWindow > 0 && portalWindow < 1
    ? Math.sin(Math.PI * portalWindow)
    : 0;

  // 5 passos (2,5 ciclos completos) ao longo do trecho: sin(5π) = 0 garante pouso neutro na chegada.
  const strideEase = smootherstep(u);
  const stridePhase = strideEase * 5 * Math.PI;
  const avatarWalkWeight = smoothstep(u / 0.14) * (1 - smoothstep((u - 0.84) / 0.16));

  const bobScale = envelope * (style === 'corridor' ? 1 : 0.4);
  const bobX = (Math.sin(stridePhase) * 0.009 * bobScale) || 0;
  const bobY = (-(1 - Math.cos(stridePhase * 2)) * 0.5 * 0.015 * bobScale) || 0;

  // No enquadramento próximo (God of War), o avatar avança ~28 cm à frente no impulso e a câmera encosta de volta na chegada.
  const leadPulse = Math.sin(Math.PI * smoothstep(u / 0.92));
  const avatarDistance = AVATAR_IDLE_DISTANCE + 0.28 * leadPulse;

  return {
    act,
    blend,
    zOffsetA,
    zOffsetB,
    fovDelta,
    peripheralBlur,
    bobX,
    bobY,
    avatarDistance,
    avatarWalkWeight,
    stridePhase,
  };
}

/** Relógio de caminhada que só avança em tempo visível e pausa em retrato móvel. */
export class WalkTimeline {
  phase: WalkPhase = 'loading';
  elapsed = 0;

  constructor(
    readonly walkSeconds: number,
    readonly alignSeconds = 0.25,
  ) {
    if (!Number.isFinite(walkSeconds) || walkSeconds <= 0) {
      throw new Error('Duração de caminhada inválida.');
    }
    if (!Number.isFinite(alignSeconds) || alignSeconds <= 0) {
      throw new Error('Duração de alinhamento inválida.');
    }
  }

  start(): void {
    this.phase = 'aligning';
    this.elapsed = 0;
  }

  get duration(): number {
    return this.phase === 'walking' ? this.walkSeconds : this.alignSeconds;
  }

  get progress(): number {
    return clamp01(this.elapsed / this.duration);
  }

  advance(seconds: number): boolean {
    if (this.phase === 'loading' || this.phase === 'idle') return false;
    const clamped = Math.max(0, Math.min(0.05, Number.isFinite(seconds) ? seconds : 0));
    this.elapsed += clamped;
    return this.elapsed >= this.duration;
  }

  next(): void {
    if (this.phase === 'aligning') {
      this.phase = 'walking';
      this.elapsed = 0;
    } else if (this.phase === 'walking') {
      this.phase = 'idle';
      this.elapsed = 0;
    }
  }
}
