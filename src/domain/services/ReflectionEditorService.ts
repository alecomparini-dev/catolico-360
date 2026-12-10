import type { MirrorConfig } from '@domain/entities/Mirror';
import { InvalidPolygonError } from '@domain/errors/DomainError';
import { isFiniteVector3D, type Vector3D } from '@domain/value-objects/Vector3D';
import { err, ok, type Result } from '@shared/types/Result';

export const MIN_REFLECTION_VERTICES = 3;
export const MIN_REFLECTION_DISTANCE = 60;
export const MAX_REFLECTION_DISTANCE = 480;
export const DEFAULT_REFLECTION_DISTANCE = 220;
export const MIN_REFLECTION_YAW_DEG = -70;
export const MAX_REFLECTION_YAW_DEG = 70;
export const DEFAULT_REFLECTION_YAW_DEG = 0;
export const MIN_REFLECTION_OPACITY = 0.1;
export const MAX_REFLECTION_OPACITY = 1.0;
export const DEFAULT_REFLECTION_OPACITY = 1.0;

const MIN_DIRECTION_LENGTH_SQ = 1e-10;

export interface CreateReflectionOptions {
  readonly id?: string;
  readonly name?: string;
  readonly enabled?: boolean;
  readonly distance?: number;
  readonly yawDeg?: number;
  readonly opacity?: number;
}

export interface CreateReflectionResult {
  readonly reflections: MirrorConfig[];
  readonly createdIndex: number;
  readonly created: MirrorConfig;
}

export interface ReflectionPropertiesPatch {
  readonly name?: string;
  readonly enabled?: boolean;
  readonly distance?: number;
  readonly yawDeg?: number;
  readonly opacity?: number;
}

export interface InsertReflectionVertexResult {
  readonly reflections: MirrorConfig[];
  readonly insertedIndex: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function validateReflectionIndex(
  reflections: readonly MirrorConfig[],
  reflectionIndex: number,
): InvalidPolygonError | null {
  if (
    !Number.isInteger(reflectionIndex) ||
    reflectionIndex < 0 ||
    reflectionIndex >= reflections.length
  ) {
    return new InvalidPolygonError(`Índice de reflexo inválido: ${reflectionIndex}.`);
  }
  return null;
}

function validateVertexIndex(
  dirs: readonly Vector3D[],
  vertexIndex: number,
): InvalidPolygonError | null {
  if (!Number.isInteger(vertexIndex) || vertexIndex < 0 || vertexIndex >= dirs.length) {
    return new InvalidPolygonError(`Índice de ponto do reflexo inválido: ${vertexIndex}.`);
  }
  return null;
}

/**
 * Validates and normalizes a 3D direction vector onto the unit sphere.
 */
export function normalizeReflectionDirection(
  dir: Vector3D,
): Result<Vector3D, InvalidPolygonError> {
  if (!isFiniteVector3D(dir)) {
    return err(new InvalidPolygonError('Direção do ponto do reflexo contém coordenadas inválidas.'));
  }

  const lenSq = dir.x * dir.x + dir.y * dir.y + dir.z * dir.z;
  if (lenSq < MIN_DIRECTION_LENGTH_SQ) {
    return err(new InvalidPolygonError('Direção do ponto do reflexo não pode ser nula.'));
  }

  const invLen = 1 / Math.sqrt(lenSq);
  return ok({
    x: dir.x * invLen,
    y: dir.y * invLen,
    z: dir.z * invLen,
  });
}

function generateNextReflectionId(reflections: readonly MirrorConfig[]): string {
  const existingIds = new Set(reflections.map((item) => item.id));
  let counter = reflections.length + 1;
  while (existingIds.has(`reflection-${counter}`)) {
    counter += 1;
  }
  return `reflection-${counter}`;
}

function generateNextReflectionName(reflections: readonly MirrorConfig[]): string {
  const existingNames = new Set(reflections.map((item) => item.name.trim().toLowerCase()));
  let counter = reflections.length + 1;
  while (existingNames.has(`reflexo ${counter}`)) {
    counter += 1;
  }
  return `Reflexo ${counter}`;
}

/**
 * Creates a new reflection from at least 3 unit direction vectors and appends it to the list.
 */
export function createReflection(
  reflections: readonly MirrorConfig[],
  dirs: readonly Vector3D[],
  options: CreateReflectionOptions = {},
): Result<CreateReflectionResult, InvalidPolygonError> {
  if (dirs.length < MIN_REFLECTION_VERTICES) {
    return err(
      new InvalidPolygonError(
        `Um reflexo precisa ter pelo menos ${MIN_REFLECTION_VERTICES} pontos.`,
      ),
    );
  }

  const normalizedDirs: Vector3D[] = [];
  for (const dir of dirs) {
    const normalized = normalizeReflectionDirection(dir);
    if (!normalized.ok) {
      return normalized;
    }
    normalizedDirs.push(normalized.value);
  }

  const id =
    typeof options.id === 'string' && options.id.trim().length > 0
      ? options.id.trim()
      : generateNextReflectionId(reflections);

  const name =
    typeof options.name === 'string' && options.name.trim().length > 0
      ? options.name.trim()
      : generateNextReflectionName(reflections);

  const distance =
    typeof options.distance === 'number' && Number.isFinite(options.distance)
      ? clamp(options.distance, MIN_REFLECTION_DISTANCE, MAX_REFLECTION_DISTANCE)
      : DEFAULT_REFLECTION_DISTANCE;

  const yawDeg =
    typeof options.yawDeg === 'number' && Number.isFinite(options.yawDeg)
      ? clamp(options.yawDeg, MIN_REFLECTION_YAW_DEG, MAX_REFLECTION_YAW_DEG)
      : DEFAULT_REFLECTION_YAW_DEG;

  const opacity =
    typeof options.opacity === 'number' && Number.isFinite(options.opacity)
      ? clamp(options.opacity, MIN_REFLECTION_OPACITY, MAX_REFLECTION_OPACITY)
      : DEFAULT_REFLECTION_OPACITY;

  const created: MirrorConfig = {
    id,
    name,
    enabled: typeof options.enabled === 'boolean' ? options.enabled : true,
    dirs: normalizedDirs,
    distance,
    yawDeg,
    opacity,
  };

  const updated = [...reflections, created];
  return ok({
    reflections: updated,
    createdIndex: updated.length - 1,
    created,
  });
}

/**
 * Updates editable properties of an existing reflection (name, enabled, distance, yawDeg, opacity).
 */
export function updateReflectionProperties(
  reflections: readonly MirrorConfig[],
  reflectionIndex: number,
  patch: ReflectionPropertiesPatch,
): Result<MirrorConfig[], InvalidPolygonError> {
  const indexError = validateReflectionIndex(reflections, reflectionIndex);
  if (indexError) return err(indexError);

  const current = reflections[reflectionIndex];
  const nextName =
    patch.name !== undefined
      ? patch.name.trim().length > 0
        ? patch.name.trim()
        : current.name
      : current.name;

  const nextDistance =
    patch.distance !== undefined && Number.isFinite(patch.distance)
      ? clamp(patch.distance, MIN_REFLECTION_DISTANCE, MAX_REFLECTION_DISTANCE)
      : current.distance;

  const nextYawDeg =
    patch.yawDeg !== undefined && Number.isFinite(patch.yawDeg)
      ? clamp(patch.yawDeg, MIN_REFLECTION_YAW_DEG, MAX_REFLECTION_YAW_DEG)
      : current.yawDeg;

  const nextOpacity =
    patch.opacity !== undefined && Number.isFinite(patch.opacity)
      ? clamp(patch.opacity, MIN_REFLECTION_OPACITY, MAX_REFLECTION_OPACITY)
      : current.opacity;

  const nextEnabled =
    typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled;

  const updatedReflection: MirrorConfig = {
    ...current,
    name: nextName,
    enabled: nextEnabled,
    distance: nextDistance,
    yawDeg: nextYawDeg,
    opacity: nextOpacity,
  };

  return ok(
    reflections.map((item, idx) => (idx === reflectionIndex ? updatedReflection : item)),
  );
}

/**
 * Removes an entire reflection by index.
 */
export function removeReflection(
  reflections: readonly MirrorConfig[],
  reflectionIndex: number,
): Result<MirrorConfig[], InvalidPolygonError> {
  const indexError = validateReflectionIndex(reflections, reflectionIndex);
  if (indexError) return err(indexError);

  return ok(reflections.filter((_, idx) => idx !== reflectionIndex));
}

/**
 * Computes the normalized midpoint direction of each edge (i -> (i + 1) % length) of a reflection.
 */
export function computeReflectionEdgeMidpointDirs(dirs: readonly Vector3D[]): Vector3D[] {
  if (dirs.length < 2) {
    return [];
  }

  const midpoints: Vector3D[] = [];
  for (let i = 0; i < dirs.length; i++) {
    const current = dirs[i];
    const next = dirs[(i + 1) % dirs.length];
    const sum: Vector3D = {
      x: current.x + next.x,
      y: current.y + next.y,
      z: current.z + next.z,
    };
    const normalized = normalizeReflectionDirection(sum);
    midpoints.push(normalized.ok ? normalized.value : { ...current });
  }

  return midpoints;
}

/**
 * Moves a single vertex direction of an existing reflection.
 */
export function moveReflectionVertex(
  reflections: readonly MirrorConfig[],
  reflectionIndex: number,
  vertexIndex: number,
  newDir: Vector3D,
): Result<MirrorConfig[], InvalidPolygonError> {
  const indexError = validateReflectionIndex(reflections, reflectionIndex);
  if (indexError) return err(indexError);

  const reflection = reflections[reflectionIndex];
  const vertError = validateVertexIndex(reflection.dirs, vertexIndex);
  if (vertError) return err(vertError);

  const normalized = normalizeReflectionDirection(newDir);
  if (!normalized.ok) return normalized;

  const updatedDirs = reflection.dirs.map((dir, idx) =>
    idx === vertexIndex ? normalized.value : { ...dir },
  );

  return ok(
    reflections.map((item, idx) =>
      idx === reflectionIndex ? { ...item, dirs: updatedDirs } : item,
    ),
  );
}

/**
 * Moves a pending (not yet closed) reflection direction point.
 */
export function movePendingReflectionDir(
  dirs: readonly Vector3D[],
  dirIndex: number,
  newDir: Vector3D,
): Result<Vector3D[], InvalidPolygonError> {
  const vertError = validateVertexIndex(dirs, dirIndex);
  if (vertError) return err(vertError);

  const normalized = normalizeReflectionDirection(newDir);
  if (!normalized.ok) return normalized;

  return ok(dirs.map((dir, idx) => (idx === dirIndex ? normalized.value : { ...dir })));
}

/**
 * Inserts a new vertex on the edge starting at `edgeIndex` (between `edgeIndex` and `edgeIndex + 1`).
 * When `dir` is omitted, inserts the normalized midpoint of the edge.
 */
export function insertReflectionVertex(
  reflections: readonly MirrorConfig[],
  reflectionIndex: number,
  edgeIndex: number,
  dir?: Vector3D,
): Result<InsertReflectionVertexResult, InvalidPolygonError> {
  const indexError = validateReflectionIndex(reflections, reflectionIndex);
  if (indexError) return err(indexError);

  const reflection = reflections[reflectionIndex];
  if (reflection.dirs.length < MIN_REFLECTION_VERTICES) {
    return err(
      new InvalidPolygonError(
        `Um reflexo precisa ter pelo menos ${MIN_REFLECTION_VERTICES} pontos para inserir vértices.`,
      ),
    );
  }

  const edgeError = validateVertexIndex(reflection.dirs, edgeIndex);
  if (edgeError) return err(edgeError);

  let dirToInsert: Vector3D;
  if (dir !== undefined) {
    const normalized = normalizeReflectionDirection(dir);
    if (!normalized.ok) return normalized;
    dirToInsert = normalized.value;
  } else {
    const current = reflection.dirs[edgeIndex];
    const next = reflection.dirs[(edgeIndex + 1) % reflection.dirs.length];
    const midNormalized = normalizeReflectionDirection({
      x: current.x + next.x,
      y: current.y + next.y,
      z: current.z + next.z,
    });
    if (!midNormalized.ok) return midNormalized;
    dirToInsert = midNormalized.value;
  }

  const insertedIndex = edgeIndex + 1;
  const updatedDirs: Vector3D[] = [
    ...reflection.dirs.slice(0, insertedIndex).map((pt) => ({ ...pt })),
    dirToInsert,
    ...reflection.dirs.slice(insertedIndex).map((pt) => ({ ...pt })),
  ];

  const updatedReflections = reflections.map((item, idx) =>
    idx === reflectionIndex ? { ...item, dirs: updatedDirs } : item,
  );

  return ok({ reflections: updatedReflections, insertedIndex });
}

/**
 * Removes a vertex from an existing reflection, enforcing the minimum of 3 vertices.
 */
export function removeReflectionVertex(
  reflections: readonly MirrorConfig[],
  reflectionIndex: number,
  vertexIndex: number,
): Result<MirrorConfig[], InvalidPolygonError> {
  const indexError = validateReflectionIndex(reflections, reflectionIndex);
  if (indexError) return err(indexError);

  const reflection = reflections[reflectionIndex];
  const vertError = validateVertexIndex(reflection.dirs, vertexIndex);
  if (vertError) return err(vertError);

  if (reflection.dirs.length <= MIN_REFLECTION_VERTICES) {
    return err(
      new InvalidPolygonError(
        `Um reflexo precisa manter pelo menos ${MIN_REFLECTION_VERTICES} pontos.`,
      ),
    );
  }

  const updatedDirs = reflection.dirs
    .filter((_, idx) => idx !== vertexIndex)
    .map((pt) => ({ ...pt }));

  return ok(
    reflections.map((item, idx) =>
      idx === reflectionIndex ? { ...item, dirs: updatedDirs } : item,
    ),
  );
}

/**
 * Removes a pending reflection direction point by index.
 */
export function removePendingReflectionDir(
  dirs: readonly Vector3D[],
  dirIndex: number,
): Result<Vector3D[], InvalidPolygonError> {
  const vertError = validateVertexIndex(dirs, dirIndex);
  if (vertError) return err(vertError);

  return ok(dirs.filter((_, idx) => idx !== dirIndex).map((pt) => ({ ...pt })));
}
