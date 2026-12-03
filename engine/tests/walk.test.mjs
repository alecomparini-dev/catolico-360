import assert from 'node:assert/strict';
import test from 'node:test';
import { Avatar } from '../src/Avatar.ts';
import {
  AVATAR_IDLE_DISTANCE,
  WalkTimeline,
  computeAlignDuration,
  sampleCorridorWalk,
  shortestAngle,
  shouldSwapAvatarHeading,
} from '../src/WalkMath.ts';

test('os extremos da caminhada encaixam exatamente nos centros de P0 e P1 sem salto visual', () => {
  const start = sampleCorridorWalk(0, 'corridor');
  assert.equal(start.act, 1);
  assert.equal(start.blend, 0);
  assert.equal(start.zOffsetA, 0);
  assert.equal(start.fovDelta, 0);
  assert.equal(start.peripheralBlur, 0);
  assert.equal(start.bobX, 0);
  assert.equal(start.bobY, 0);
  assert.equal(start.avatarWalkWeight, 0);
  assert.equal(start.avatarDistance, AVATAR_IDLE_DISTANCE);

  const end = sampleCorridorWalk(1, 'corridor');
  assert.equal(end.act, 3);
  assert.equal(end.blend, 1);
  assert.equal(end.zOffsetB, 0);
  assert.equal(end.fovDelta, 0);
  assert.equal(end.peripheralBlur, 0);
  assert.ok(Math.abs(end.bobX) < 1e-12);
  assert.ok(Math.abs(end.bobY) < 1e-12);
  assert.equal(end.avatarWalkWeight, 0);
  assert.ok(Math.abs(end.avatarDistance - AVATAR_IDLE_DISTANCE) < 1e-12);
  // Passo termina passando pela postura neutra (sin(5π) ≈ 0).
  assert.ok(Math.abs(Math.sin(end.stridePhase)) < 1e-12);
});

test('a coreografia em 3 atos desloca a câmera em 3D no modo corredor e usa apenas FOV no modo zoom', () => {
  const midCorridor = sampleCorridorWalk(0.5, 'corridor');
  assert.equal(midCorridor.act, 2);
  assert.ok(midCorridor.zOffsetA < -1.0);
  assert.ok(midCorridor.zOffsetB > 0.5);
  assert.ok(midCorridor.peripheralBlur > 0.8);
  assert.ok(midCorridor.avatarWalkWeight > 0.95);
  assert.ok(midCorridor.avatarDistance > AVATAR_IDLE_DISTANCE);

  const midZoom = sampleCorridorWalk(0.5, 'zoom');
  assert.equal(midZoom.zOffsetA, 0);
  assert.equal(midZoom.zOffsetB, 0);
  assert.ok(midZoom.fovDelta < midCorridor.fovDelta);
});

test('o avatar só reposiciona de corredor quando está fora do campo de visão (>88°)', () => {
  assert.equal(shouldSwapAvatarHeading(40, 0, 180), false);
  assert.equal(shouldSwapAvatarHeading(85, 0, 180), false);
  assert.equal(shouldSwapAvatarHeading(95, 0, 180), true);
  assert.equal(shouldSwapAvatarHeading(180, 0, 180), true);
  assert.equal(shouldSwapAvatarHeading(80, 180, 0), true);
});

test('alinhamento usa o menor arco ao cruzar 360° e ajusta duração pelo desvio angular', () => {
  assert.ok(Math.abs(shortestAngle(-359 * Math.PI / 180, 0) + Math.PI / 180) < 1e-10);
  assert.ok(computeAlignDuration(0, 0) <= 0.09);
  assert.ok(computeAlignDuration(Math.PI / 4, 0) >= 0.35);
});

test('WalkTimeline respeita carregamento, pausa em retrato e limite de frame atrasado', () => {
  const timeline = new WalkTimeline(1.0, 0.2);
  assert.equal(timeline.advance(5), false);
  assert.equal(timeline.elapsed, 0);

  timeline.start();
  assert.equal(timeline.phase, 'aligning');
  timeline.advance(10); // Trava em 0,05 s por frame.
  assert.equal(timeline.elapsed, 0.05);
  while (!timeline.advance(0.05)) {}
  timeline.next();

  assert.equal(timeline.phase, 'walking');
  assert.equal(timeline.advance(0), false); // Pausado em retrato.
  assert.equal(timeline.progress, 0);
  while (!timeline.advance(0.05)) {}
  timeline.next();

  assert.equal(timeline.phase, 'idle');
  assert.throws(() => new WalkTimeline(0));
});

test('Avatar atualiza pose de Idle e Walk sem erros e libera recursos no dispose', () => {
  const avatar = new Avatar();
  assert.equal(avatar.isVisible, true);
  avatar.update({ x: 0, z: -2.65, headingDeg: 0, walkWeight: 0, stridePhase: 0, idleTime: 1.2 });
  avatar.update({ x: 0, z: -2.9, headingDeg: 0, walkWeight: 1, stridePhase: Math.PI / 3, idleTime: 1.5 });
  avatar.setVisible(false);
  assert.equal(avatar.isVisible, false);
  avatar.dispose();
});
