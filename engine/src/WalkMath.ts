export type WalkPhase = 'idle' | 'loading' | 'aligning' | 'walking';
export type TransitionStyle = 'corridor' | 'zoom';

export const CAMERA_HEIGHT = 1.66;
export const AVATAR_ORBIT_DISTANCE = 1.45;
export const AVATAR_IDLE_DISTANCE = AVATAR_ORBIT_DISTANCE;
export const MAX_ORBIT_PITCH = 78 * Math.PI / 180;
export const MAX_AVATAR_TURN_LAG = 36 * Math.PI / 180;
export const BASE_WALK_SECONDS = 2.55;

const MIN_ORBIT_HORIZ_UP = 0.68;
const MIN_ORBIT_HORIZ_DOWN = 0.45;
const ORBIT_VERTICAL_SWING = 0.92;
const AVATAR_TURN_FOLLOW_RATE = 5.6;

export interface OrbitCameraPose {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
}

export interface AvatarFollowState {
  avatarYaw: number;
  leadYaw: number;
  turnStepWeight: number;
  turnStridePhase: number;
}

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

/**
 * Calcula a pose da câmera orbital ao redor do avatar fixo em (0, 0, 0).
 * Em inclinação neutra (pitch = 0), mantém altura exata CAMERA_HEIGHT e raio `distance`
 * para encaixar sem salto visual na entrada e saída de `CorridorWalk`.
 * Em inclinações extremas, preserva distância horizontal mínima e altura acima do piso.
 */
export function computeOrbitCamera(
  yaw: number,
  pitch: number,
  distance = AVATAR_ORBIT_DISTANCE,
): OrbitCameraPose {
  const clampedPitch = Math.max(-MAX_ORBIT_PITCH, Math.min(MAX_ORBIT_PITCH, pitch));
  const minHoriz = clampedPitch >= 0 ? MIN_ORBIT_HORIZ_UP : MIN_ORBIT_HORIZ_DOWN;
  const horizRadius = minHoriz + Math.max(0, distance - minHoriz) * Math.cos(clampedPitch);
  return {
    x: Math.sin(yaw) * horizRadius,
    y: CAMERA_HEIGHT - ORBIT_VERTICAL_SWING * Math.sin(clampedPitch),
    z: Math.cos(yaw) * horizRadius,
    pitch: clampedPitch,
    yaw,
  };
}

/**
 * Faz o avatar acompanhar organicamente o giro da câmera mantendo sempre as costas / 3-quartos
 * voltados para a câmera: limita o atraso máximo em giros bruscos e aproxima suavemente até alinhar.
 */
export function stepAvatarFollow(
  currentAvatarYaw: number,
  targetCameraYaw: number,
  elapsedSeconds: number,
  prevTurnStepWeight = 0,
  prevTurnStridePhase = 0,
): AvatarFollowState {
  let avatarYaw = currentAvatarYaw;
  let delta = shortestAngle(avatarYaw, targetCameraYaw);
  let pulled = 0;

  if (Math.abs(delta) > MAX_AVATAR_TURN_LAG) {
    pulled = delta - Math.sign(delta) * MAX_AVATAR_TURN_LAG;
    avatarYaw += pulled;
    delta = shortestAngle(avatarYaw, targetCameraYaw);
  }

  const dt = Math.max(0, Math.min(0.05, Number.isFinite(elapsedSeconds) ? elapsedSeconds : 0));
  let moved = 0;
  if (dt > 0) {
    const factor = 1 - Math.exp(-AVATAR_TURN_FOLLOW_RATE * dt);
    moved = delta * factor;
    avatarYaw += moved;
    delta = shortestAngle(avatarYaw, targetCameraYaw);
  }

  avatarYaw = ((avatarYaw + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  const totalTurn = Math.abs(pulled + moved);
  const angularSpeed = dt > 1e-4 ? totalTurn / dt : 0;
  const targetWeight = clamp01((angularSpeed - 0.08) / 2.2) * 0.26;
  const weightBlend = dt > 0 ? 1 - Math.exp(-12 * dt) : 0;
  const turnStepWeight = prevTurnStepWeight + (targetWeight - prevTurnStepWeight) * weightBlend;
  const turnStridePhase = (prevTurnStridePhase + totalTurn * 2.8) % (2 * Math.PI);

  return {
    avatarYaw,
    leadYaw: delta,
    turnStepWeight,
    turnStridePhase,
  };
}

/** Alinhamento rápido quando câmera e avatar já apontam ao corredor; suave quando o avatar gira o corpo (ex.: 180°). */
export function computeAlignDuration(
  yawDeltaRadians: number,
  pitchDeltaRadians: number,
  avatarYawDeltaRadians = 0,
): number {
  const cameraAngle = Math.hypot(yawDeltaRadians, pitchDeltaRadians);
  const cameraRatio = clamp01(cameraAngle / (45 * Math.PI / 180));
  const avatarRatio = clamp01(Math.abs(avatarYawDeltaRadians) / Math.PI);
  return 0.08 + Math.max(0.32 * cameraRatio, 0.36 * avatarRatio);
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
