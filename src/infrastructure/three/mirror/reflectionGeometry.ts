import * as THREE from 'three';
import type { MirrorConfig } from '@domain/entities/Mirror';

export interface ReflectionPlaneProjection {
  readonly centerDir: THREE.Vector3;
  readonly planeNormal: THREE.Vector3;
  readonly planePoint: THREE.Vector3;
  readonly xAxis: THREE.Vector3;
  readonly yAxis: THREE.Vector3;
  readonly zAxis: THREE.Vector3;
  readonly basisMatrix: THREE.Matrix4;
  readonly worldPoints: THREE.Vector3[];
}

const WORLD_UP = new THREE.Vector3(0, 1, 0);

/**
 * Projects a reflection's unit direction vectors onto its configured 3D plane
 * defined by `distance` and `yawDeg`.
 */
export function computeReflectionPlaneProjection(
  reflection: Pick<MirrorConfig, 'dirs' | 'distance' | 'yawDeg'>,
): ReflectionPlaneProjection | null {
  if (reflection.dirs.length < 3) {
    return null;
  }

  const normalizedDirs = reflection.dirs.map((d) =>
    new THREE.Vector3(d.x, d.y, d.z).normalize(),
  );

  const centerDir = new THREE.Vector3();
  for (const dir of normalizedDirs) {
    centerDir.add(dir);
  }
  if (centerDir.lengthSq() < 1e-6) {
    centerDir.set(0, 0, -1);
  }
  centerDir.normalize();

  const horizDir = new THREE.Vector3(centerDir.x, 0, centerDir.z);
  if (horizDir.lengthSq() < 1e-6) {
    horizDir.set(0, 0, -1);
  }
  horizDir.normalize();

  const planeNormal = horizDir.clone().negate();
  planeNormal.applyAxisAngle(WORLD_UP, THREE.MathUtils.degToRad(reflection.yawDeg));
  planeNormal.normalize();

  const planePoint = centerDir.clone().multiplyScalar(reflection.distance);
  const planeConstant = planePoint.dot(planeNormal);

  const worldPoints: THREE.Vector3[] = [];
  for (const dir of normalizedDirs) {
    let denom = dir.dot(planeNormal);
    if (denom > -0.05) {
      denom = -0.05;
    }
    const t = planeConstant / denom;
    worldPoints.push(dir.clone().multiplyScalar(Math.max(10, t)));
  }

  const zAxis = planeNormal.clone().normalize();
  const xAxis = new THREE.Vector3().crossVectors(WORLD_UP, zAxis).normalize();
  const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();
  const basisMatrix = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);

  return {
    centerDir,
    planeNormal,
    planePoint,
    xAxis,
    yAxis,
    zAxis,
    basisMatrix,
    worldPoints,
  };
}

/**
 * Builds a local-space ShapeGeometry for the reflector mesh from its 3D plane projection.
 */
export function buildReflectionShapeGeometry(
  projection: ReflectionPlaneProjection,
): THREE.ShapeGeometry {
  const shape = new THREE.Shape();
  for (let i = 0; i < projection.worldPoints.length; i++) {
    const rel = projection.worldPoints[i].clone().sub(projection.planePoint);
    const lx = rel.dot(projection.xAxis);
    const ly = rel.dot(projection.yAxis);
    if (i === 0) {
      shape.moveTo(lx, ly);
    } else {
      shape.lineTo(lx, ly);
    }
  }
  shape.closePath();

  return new THREE.ShapeGeometry(shape);
}
