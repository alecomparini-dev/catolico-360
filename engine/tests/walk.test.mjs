import assert from 'node:assert/strict';
import test from 'node:test';
import { Avatar } from '../src/Avatar.ts';
import {
  AVATAR_IDLE_DISTANCE,
  AVATAR_ORBIT_DISTANCE,
  CAMERA_HEIGHT,
  MAX_AVATAR_TURN_LAG,
  MAX_ORBIT_PITCH,
  WalkTimeline,
  computeAlignDuration,
  computeOrbitCamera,
  sampleCorridorWalk,
  shortestAngle,
  stepAvatarFollow,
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

test('câmera orbital mantém o avatar no eixo central nos 360° e respeita limites de piso e distância', () => {
  for (const deg of [0, 45, 90, 135, 180, 225, 270, 315]) {
    const yaw = -deg * Math.PI / 180;
    const neutral = computeOrbitCamera(yaw, 0);
    assert.ok(Math.abs(neutral.y - CAMERA_HEIGHT) < 1e-12);
    assert.ok(Math.abs(Math.hypot(neutral.x, neutral.z) - AVATAR_ORBIT_DISTANCE) < 1e-12);

    // Vetor da câmera até o avatar (0, y, 0) projetado no eixo direito da câmera deve ser zero (centro da tela).
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const lateralProjection = (-neutral.x) * rightX + (-neutral.z) * rightZ;
    assert.ok(Math.abs(lateralProjection) < 1e-12);

    // Vetor da câmera até o avatar projetado no eixo frontal (-sin(yaw), -cos(yaw)) deve ser positivo (avatar à frente da câmera).
    const forwardProjection = (-neutral.x) * (-Math.sin(yaw)) + (-neutral.z) * (-Math.cos(yaw));
    assert.ok(Math.abs(forwardProjection - AVATAR_ORBIT_DISTANCE) < 1e-12);
  }

  const lookingUp = computeOrbitCamera(0, Math.PI / 2);
  assert.equal(lookingUp.pitch, MAX_ORBIT_PITCH);
  assert.ok(lookingUp.y > 0.7);
  assert.ok(Math.hypot(lookingUp.x, lookingUp.z) >= 0.68);

  const lookingDown = computeOrbitCamera(0, -Math.PI / 2);
  assert.equal(lookingDown.pitch, -MAX_ORBIT_PITCH);
  assert.ok(lookingDown.y > CAMERA_HEIGHT);
  assert.ok(Math.hypot(lookingDown.x, lookingDown.z) >= 0.45);
});

test('avatar acompanha organicamente o giro da câmera mantendo sempre as costas (<= 36°) e convergindo suavemente', () => {
  // Mesmo num giro brusco de 150°, o atraso nunca ultrapassa MAX_AVATAR_TURN_LAG (~36°).
  const targetYaw = -150 * Math.PI / 180;
  let state = stepAvatarFollow(0, targetYaw, 0.016, 0, 0);
  assert.ok(Math.abs(state.leadYaw) <= MAX_AVATAR_TURN_LAG + 1e-9);
  assert.ok(state.turnStepWeight > 0);

  // Nos frames seguintes parado, o corpo termina de alinhar as costas com a câmera e cessa o passo de pivô.
  for (let i = 0; i < 60; i += 1) {
    state = stepAvatarFollow(state.avatarYaw, targetYaw, 0.016, state.turnStepWeight, state.turnStridePhase);
  }
  assert.ok(Math.abs(shortestAngle(state.avatarYaw, targetYaw)) < 0.01);
  assert.ok(state.turnStepWeight < 0.01);
});

test('alinhamento usa o menor arco ao cruzar 360° e reserva tempo para o avatar girar o corpo', () => {
  assert.ok(Math.abs(shortestAngle(-359 * Math.PI / 180, 0) + Math.PI / 180) < 1e-10);
  assert.ok(computeAlignDuration(0, 0, 0) <= 0.09);
  assert.ok(computeAlignDuration(Math.PI / 4, 0, 0) >= 0.35);
  // Mesmo com a câmera já alinhada ao rumo 180°, se o avatar está de frente (180° de giro), a virada é suave.
  assert.ok(computeAlignDuration(0, 0, Math.PI) >= 0.42);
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

test('Avatar atualiza pose de Idle e Walk no centro (0, 0) em todos os rumos e libera recursos no dispose', () => {
  const avatar = new Avatar();
  assert.equal(avatar.isVisible, true);
  for (const headingDeg of [0, 90, 180, 270]) {
    avatar.update({ x: 0, z: 0, headingDeg, walkWeight: 0, stridePhase: 0, idleTime: 1.2 });
  }
  avatar.update({ x: 0, z: 0, headingDeg: 180, walkWeight: 1, stridePhase: Math.PI / 3, idleTime: 1.5 });
  avatar.setVisible(false);
  assert.equal(avatar.isVisible, false);
  avatar.dispose();
});
