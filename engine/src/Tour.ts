export type PointId = 'P0' | 'P1';

export interface PanoramaFace {
  name: string;
  preview: string;
  full: string;
}

export interface TourConnection {
  to: PointId;
  departureHeading: number;
  arrivalHeading: number;
  departureLabel: string;
}

// Ângulo provisório do Degrau 4; validar a tolerância em aparelho físico.
export const MAX_ROUTE_HEADING_OFFSET = 40;

export interface TourPoint {
  id: PointId;
  name: string;
  description: string;
  panorama: readonly PanoramaFace[];
  panoramaYaw: number;
  defaultHeading: number;
  // Unidade esquemática: a distância real entre capturas ainda não foi medida.
  position: Readonly<{ x: number; y: number; z: number }>;
  connections: readonly TourConnection[];
}

// Ordem das faces da BoxGeometry: +X, -X, +Y, -Y, +Z, -Z.
const p0Faces: readonly PanoramaFace[] = [
  { name: 'px', preview: new URL('../assets/panoramas/p0/preview/px.webp', import.meta.url).href, full: new URL('../assets/panoramas/p0/full/px.webp', import.meta.url).href },
  { name: 'nx', preview: new URL('../assets/panoramas/p0/preview/nx.webp', import.meta.url).href, full: new URL('../assets/panoramas/p0/full/nx.webp', import.meta.url).href },
  { name: 'py', preview: new URL('../assets/panoramas/p0/preview/py.webp', import.meta.url).href, full: new URL('../assets/panoramas/p0/full/py.webp', import.meta.url).href },
  { name: 'ny', preview: new URL('../assets/panoramas/p0/preview/ny.webp', import.meta.url).href, full: new URL('../assets/panoramas/p0/full/ny.webp', import.meta.url).href },
  { name: 'pz', preview: new URL('../assets/panoramas/p0/preview/pz.webp', import.meta.url).href, full: new URL('../assets/panoramas/p0/full/pz.webp', import.meta.url).href },
  { name: 'nz', preview: new URL('../assets/panoramas/p0/preview/nz.webp', import.meta.url).href, full: new URL('../assets/panoramas/p0/full/nz.webp', import.meta.url).href },
];

const p1Faces: readonly PanoramaFace[] = [
  { name: 'px', preview: new URL('../assets/panoramas/p1/preview/px.webp', import.meta.url).href, full: new URL('../assets/panoramas/p1/full/px.webp', import.meta.url).href },
  { name: 'nx', preview: new URL('../assets/panoramas/p1/preview/nx.webp', import.meta.url).href, full: new URL('../assets/panoramas/p1/full/nx.webp', import.meta.url).href },
  { name: 'py', preview: new URL('../assets/panoramas/p1/preview/py.webp', import.meta.url).href, full: new URL('../assets/panoramas/p1/full/py.webp', import.meta.url).href },
  { name: 'ny', preview: new URL('../assets/panoramas/p1/preview/ny.webp', import.meta.url).href, full: new URL('../assets/panoramas/p1/full/ny.webp', import.meta.url).href },
  { name: 'pz', preview: new URL('../assets/panoramas/p1/preview/pz.webp', import.meta.url).href, full: new URL('../assets/panoramas/p1/full/pz.webp', import.meta.url).href },
  { name: 'nz', preview: new URL('../assets/panoramas/p1/preview/nz.webp', import.meta.url).href, full: new URL('../assets/panoramas/p1/full/nz.webp', import.meta.url).href },
];

export const TOUR_POINTS: Readonly<Record<PointId, TourPoint>> = {
  P0: {
    id: 'P0',
    name: 'Entrada da igreja',
    description: 'Vista da entrada pelo corredor central em direção ao altar',
    panorama: p0Faces,
    panoramaYaw: 0,
    defaultHeading: 0,
    position: { x: 0, y: 0, z: 0 },
    connections: [{ to: 'P1', departureHeading: 0, arrivalHeading: 0, departureLabel: 'o altar' }],
  },
  P1: {
    id: 'P1',
    name: 'Antes do altar',
    description: 'Vista diante dos degraus, antes da mesa do altar',
    panorama: p1Faces,
    // As duas novas imagens têm o altar no centro, no rumo global 0°.
    panoramaYaw: 0,
    defaultHeading: 0,
    position: { x: 0, y: 0, z: -1 },
    connections: [{ to: 'P0', departureHeading: 180, arrivalHeading: 180, departureLabel: 'a entrada' }],
  },
};

export function getConnection(from: PointId, to: PointId): TourConnection | undefined {
  return TOUR_POINTS[from].connections.find((connection) => connection.to === to);
}

export function headingDistance(a: number, b: number): number {
  return Math.abs(((a - b + 540) % 360 + 360) % 360 - 180);
}

export function getNearestConnection(from: PointId, heading: number): TourConnection | null {
  const connections = TOUR_POINTS[from].connections;
  if (connections.length === 0) return null;
  return connections.reduce((nearest, connection) =>
    headingDistance(heading, connection.departureHeading) < headingDistance(heading, nearest.departureHeading)
      ? connection
      : nearest,
  );
}

export function getAvailableConnection(from: PointId, heading: number): TourConnection | null {
  const nearest = getNearestConnection(from, heading);
  return nearest && headingDistance(heading, nearest.departureHeading) <= MAX_ROUTE_HEADING_OFFSET
    ? nearest
    : null;
}
