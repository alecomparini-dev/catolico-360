import assert from 'node:assert/strict';
import test from 'node:test';
import { fitWalkFov, sampleWalk, shortestAngle, WalkTimeline } from '../src/WalkMath.ts';
import { loadImageResource } from '../src/ImageResource.ts';

test('o último frame chega exatamente ao destino, inclusive nos limites de cada intervalo', () => {
  const positions = [0, 0.2, 0.4, 0.6, 0.8, 1];
  assert.deepEqual(sampleWalk(0, positions), { index: 0, mix: 0 });
  assert.deepEqual(sampleWalk(0.4, positions), { index: 2, mix: 0 });
  assert.deepEqual(sampleWalk(1, positions), { index: 4, mix: 1 });
  assert.deepEqual(sampleWalk(2, positions), { index: 4, mix: 1 });
  assert.throws(() => sampleWalk(0.5, [0, 0.4, 0.3, 1]));
  assert.throws(() => sampleWalk(0.5, [0.2, 1]));
});

test('alinhar a câmera usa o caminho curto ao atravessar o norte', () => {
  assert.ok(Math.abs(shortestAngle(-359 * Math.PI / 180, 0) + Math.PI / 180) < 1e-10);
  assert.ok(Math.abs(shortestAngle(0.1, 0) + 0.1) < 1e-10);
});

test('o FOV da fotografia cobre a tela sem esticar ou revelar bordas', () => {
  assert.equal(fitWalkFov(75, 844 / 390), 75);
  const fov = fitWalkFov(90, 4);
  assert.ok(Math.abs(4 * Math.tan(fov * Math.PI / 360) - 2) < 1e-10);
  assert.equal(fitWalkFov(45, 1), 45);
});

test('carregamento e pausa não avançam o relógio; chegada só ocorre após o percurso', () => {
  const walk = new WalkTimeline(1);
  assert.equal(walk.advance(10), false);
  assert.equal(walk.elapsed, 0);
  walk.start();
  walk.advance(100); // Um frame atrasado não salta toda a sequência.
  assert.equal(walk.elapsed, 0.05);
  while (!walk.advance(0.05)) {}
  walk.next();
  assert.equal(walk.phase, 'walking');
  assert.equal(walk.advance(0), false);
  assert.equal(walk.progress, 0);
  while (!walk.advance(0.05)) {}
  walk.next();
  assert.equal(walk.phase, 'arriving');
  while (!walk.advance(0.05)) {}
  walk.next();
  assert.equal(walk.phase, 'idle');
  assert.throws(() => new WalkTimeline(0));
});

test('cancelar durante a decodificação libera o bitmap e não entrega uma textura órfã', async (context) => {
  const controller = new AbortController();
  let closed = 0;
  context.mock.method(globalThis, 'fetch', async () => new Response(new Blob(['image'])));
  const previous = globalThis.createImageBitmap;
  globalThis.createImageBitmap = async () => {
    controller.abort();
    return { close: () => { closed++; } };
  };
  try {
    await assert.rejects(loadImageResource('/frame.webp', controller.signal), { name: 'AbortError' });
    assert.equal(closed, 1);
  } finally {
    if (previous) globalThis.createImageBitmap = previous;
    else delete globalThis.createImageBitmap;
  }
});

test('falha HTTP interrompe a preparação antes de iniciar a decodificação', async (context) => {
  context.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 404 }));
  await assert.rejects(loadImageResource('/missing.webp', new AbortController().signal), /HTTP 404/);
});
