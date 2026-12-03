import type { PointId } from './Tour';

export interface WalkRoute {
  id: string;
  from: PointId;
  to: PointId;
  seconds: number;
  verticalFov: number;
  aspect: number;
  flowRange: number;
  positions: readonly number[];
  frames: readonly string[];
  forwardFlows: readonly string[];
  backwardFlows: readonly string[];
}

// Vite inclui somente imagens de execução; PNGs de geração permanecem fora do build.
const assets = import.meta.glob(['../assets/walk/*/*.webp', '../assets/walk/*/*-forward.png', '../assets/walk/*/*-backward.png'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>;

function asset(direction: string, file: string): string {
  const url = assets[`../assets/walk/${direction}/${file}`];
  if (!url) throw new Error(`Recurso de caminhada ausente: ${direction}/${file}`);
  return url;
}

function route(direction: string, from: PointId, to: PointId): WalkRoute {
  return {
    id: `${from}-${to}`, from, to, seconds: 6, verticalFov: 90, aspect: 2, flowRange: 0.35,
    positions: [0, 0.2, 0.4, 0.6, 0.8, 1],
    frames: Array.from({ length: 6 }, (_, index) => asset(direction, `${String(index).padStart(2, '0')}.webp`)),
    forwardFlows: Array.from({ length: 5 }, (_, index) => asset(direction, `${String(index).padStart(2, '0')}-forward.png`)),
    backwardFlows: Array.from({ length: 5 }, (_, index) => asset(direction, `${String(index).padStart(2, '0')}-backward.png`)),
  };
}

// Construção adiada para que uma falha de configuração seja tratada pela interface.
export function getWalkRoute(from: PointId, to: PointId): WalkRoute {
  if (from === 'P0' && to === 'P1') return route('ida', from, to);
  if (from === 'P1' && to === 'P0') return route('volta', from, to);
  throw new Error(`Não há imagens de caminhada de ${from} para ${to}.`);
}
