export type WalkPhase = 'idle' | 'loading' | 'aligning' | 'walking' | 'arriving';
export type WalkMode = 'flow' | 'dissolve';

export function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function smoothstep(value: number): number {
  const x = clamp01(value);
  return x * x * (3 - 2 * x);
}

export function shortestAngle(from: number, to: number): number {
  return ((to - from + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
}

/** Mantém a projeção dentro da fotografia mesmo em telas ultralargas. */
export function fitWalkFov(fov: number, aspect: number, sourceAspect = 2, sourceFov = 90): number {
  const tangent = Math.tan(sourceFov * Math.PI / 360);
  const available = 2 * Math.atan(tangent * Math.min(1, sourceAspect / Math.max(0.01, aspect))) * 180 / Math.PI;
  return Math.min(fov, available);
}

export function sampleWalk(progress: number, positions: readonly number[]): { index: number; mix: number } {
  if (positions.length < 2 || positions[0] !== 0 || positions.at(-1) !== 1
    || positions.some((value, i) => !Number.isFinite(value) || (i > 0 && value <= positions[i - 1]))) {
    throw new Error('A caminhada precisa de posições crescentes de 0 a 1.');
  }
  const value = clamp01(progress);
  const found = positions.findIndex((position) => position > value);
  const index = found === -1 ? positions.length - 2 : Math.max(0, found - 1);
  return { index, mix: clamp01((value - positions[index]) / (positions[index + 1] - positions[index])) };
}

/** O relógio avança por tempo visível: voltar de uma aba oculta não pula o percurso. */
export class WalkTimeline {
  phase: WalkPhase = 'loading';
  elapsed = 0;
  constructor(readonly seconds: number) {
    if (!Number.isFinite(seconds) || seconds <= 0) throw new Error('Duração de caminhada inválida.');
  }
  start(): void { this.phase = 'aligning'; this.elapsed = 0; }
  get duration(): number { return this.phase === 'walking' ? this.seconds : 0.45; }
  get progress(): number { return clamp01(this.elapsed / this.duration); }
  advance(seconds: number): boolean {
    if (this.phase === 'loading' || this.phase === 'idle') return false;
    this.elapsed += Math.max(0, Math.min(0.05, Number.isFinite(seconds) ? seconds : 0));
    return this.elapsed >= this.duration;
  }
  next(): void {
    this.phase = this.phase === 'aligning' ? 'walking' : this.phase === 'walking' ? 'arriving' : 'idle';
    this.elapsed = 0;
  }
}
