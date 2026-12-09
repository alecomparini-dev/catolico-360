export interface Vector2D {
  readonly x: number;
  readonly z: number;
}

export function createVector2D(x: number, z: number): Vector2D {
  return { x, z };
}
