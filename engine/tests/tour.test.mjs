import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAvailableConnection,
  getNearestConnection,
  headingDistance,
  MAX_ROUTE_HEADING_OFFSET,
} from '../src/Tour.ts';

test('o caminho depende do rumo da câmera, inclusive na passagem por 360°', () => {
  assert.equal(headingDistance(359, 1), 2);
  assert.equal(getAvailableConnection('P0', 0)?.to, 'P1');
  assert.equal(getAvailableConnection('P0', 360 - MAX_ROUTE_HEADING_OFFSET)?.to, 'P1');
  assert.equal(getAvailableConnection('P0', MAX_ROUTE_HEADING_OFFSET)?.to, 'P1');
  assert.equal(getAvailableConnection('P0', MAX_ROUTE_HEADING_OFFSET + 1), null);
  assert.equal(getNearestConnection('P0', 180)?.to, 'P1');
});

test('a volta só fica disponível quando a câmera aponta para a nave', () => {
  assert.equal(getAvailableConnection('P1', 0), null);
  assert.equal(getAvailableConnection('P1', 180)?.to, 'P0');
  assert.equal(getAvailableConnection('P1', 180 + MAX_ROUTE_HEADING_OFFSET)?.to, 'P0');
  assert.equal(getAvailableConnection('P1', 180 + MAX_ROUTE_HEADING_OFFSET + 1), null);
});
