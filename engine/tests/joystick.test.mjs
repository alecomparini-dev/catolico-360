import assert from 'node:assert/strict';
import test from 'node:test';
import { CameraJoystick, cameraRotationDelta } from '../src/CameraJoystick.ts';

class FakeTarget {
  listeners = new Map();
  addEventListener(type, listener) { this.listeners.set(type, listener); }
  removeEventListener(type) { this.listeners.delete(type); }
  fire(type, event = {}) { this.listeners.get(type)?.(event); }
}

class FakeJoystick extends FakeTarget {
  captured = new Set();
  classes = new Set();
  style = {};
  classList = {
    add: (name) => this.classes.add(name),
    remove: (name) => this.classes.delete(name),
  };
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100 }; }
  setPointerCapture(id) { this.captured.add(id); }
  hasPointerCapture(id) { return this.captured.has(id); }
  releasePointerCapture(id) { this.captured.delete(id); }
}

test('o joystick ignora outro dedo e zera ao soltar ou cancelar o dedo ativo', () => {
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  globalThis.window = new FakeTarget();
  globalThis.document = new FakeTarget();
  globalThis.document.hidden = false;

  try {
    const base = new FakeJoystick();
    const thumb = { style: {} };
    const inputs = [];
    const joystick = new CameraJoystick(base, thumb, (x, y) => inputs.push([x, y]));
    const pointer = (id, x, y) => ({
      pointerId: id, pointerType: 'touch', clientX: x, clientY: y, preventDefault() {},
    });

    base.fire('pointerdown', pointer(1, 50, 50));
    base.fire('pointermove', pointer(1, 82, 50));
    assert.deepEqual(inputs.at(-1), [1, 0]);
    const count = inputs.length;
    base.fire('pointerdown', pointer(2, 50, 82));
    base.fire('pointermove', pointer(2, 50, 82));
    base.fire('pointerup', pointer(2, 50, 82));
    assert.equal(inputs.length, count);
    assert.equal(base.captured.has(1), true);

    base.fire('pointerup', pointer(1, 82, 50));
    assert.deepEqual(inputs.at(-1), [0, 0]);
    assert.equal(base.captured.size, 0);
    base.fire('pointerdown', pointer(3, 50, 82));
    base.fire('pointercancel', pointer(3, 50, 82));
    assert.deepEqual(inputs.at(-1), [0, 0]);
    assert.equal(base.captured.size, 0);

    base.fire('pointerdown', pointer(4, 50, 50));
    base.fire('pointermove', pointer(4, 50, 18));
    assert.deepEqual(inputs.at(-1), [0, -1]);
    base.fire('pointerup', pointer(4, 50, 18));
    joystick.dispose();
  } finally {
    globalThis.window = oldWindow;
    globalThis.document = oldDocument;
  }
});

test('para cima olha para cima; para baixo olha para baixo', () => {
  assert.ok(cameraRotationDelta(0, -1, 1, 1).pitch > 0);
  assert.ok(cameraRotationDelta(0, 1, 1, 1).pitch < 0);
  assert.ok(cameraRotationDelta(1, 0, 1, 1).yaw < 0);
});
