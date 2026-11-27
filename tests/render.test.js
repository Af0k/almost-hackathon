import test from 'node:test';
import assert from 'node:assert/strict';
import { camera } from '../src/render.js';

test('camera centres on the survivor and clamps at map edges', () => {
  const map = { w: 48, h: 32 };
  assert.deepEqual(camera({ x: 24, y: 16 }, map, 24, 16), { x: 12, y: 8 });
  assert.deepEqual(camera({ x: 1, y: 1 }, map, 24, 16), { x: 0, y: 0 });
  assert.deepEqual(camera({ x: 47, y: 31 }, map, 24, 16), { x: 24, y: 16 });
  assert.deepEqual(camera({ x: 3, y: 3 }, { w: 10, h: 8 }, 24, 16), { x: -7, y: -4 });
});
