export interface Vector3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export function createVector3D(x: number, y: number, z: number): Vector3D {
  return { x, y, z };
}

export function normalizeVector3D(v: Vector3D): Vector3D {
  const len = Math.hypot(v.x, v.y, v.z);
  if (len < 1e-8) return { x: 0, y: 0, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function isFiniteVector3D(v: unknown): v is Vector3D {
  if (typeof v !== 'object' || v === null) return false;
  const candidate = v as Record<string, unknown>;
  return (
    typeof candidate.x === 'number' &&
    Number.isFinite(candidate.x) &&
    typeof candidate.y === 'number' &&
    Number.isFinite(candidate.y) &&
    typeof candidate.z === 'number' &&
    Number.isFinite(candidate.z)
  );
}
