import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { visibilityPolygon } from '../src/vision.js';

const wall = '#'.repeat(32);
const rows = (patch = {}) => [wall, ...Array.from({ length: 30 }, (_, i) => {
  const r = ['#', ...'.'.repeat(30), '#'];
  for (const [x, c] of Object.entries(patch[i + 1] || {})) r[x] = c;
  return r.join('');
}), wall];
const room = parseMap(rows());
const wallMap = parseMap(rows({ 16: { 13: '#' }, 10: { 13: 'W' } }));
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`);

test('open room: every ray reaches the radius', () => {
  const p = visibilityPolygon(room, { x: 16, y: 16 }, 10, 360);
  assert.equal(p.length, 361);
  for (const q of p) near(Math.hypot(q.x - 16, q.y - 16), 10);
});
test('a wall stops the ray at its face; a window does not', () => {
  const p = visibilityPolygon(wallMap, { x: 10.5, y: 16.5 }, 10, 4);
  near(p[0].x, 13.3); near(p[0].y, 16.5); // thin wall: face at centre - T/2
  near(visibilityPolygon(wallMap, { x: 10.5, y: 10.5 }, 10, 4)[0].x, 20.5);
});
test('a cone spans a0..a0+span', () => {
  const c = visibilityPolygon(room, { x: 16, y: 16 }, 2, 2, 0, Math.PI / 2);
  assert.equal(c.length, 3);
  near(c[2].x, 16); near(c[2].y, 18);
});
test('the map edge is solid', () => {
  const p = visibilityPolygon(room, { x: 1.5, y: 1.5 }, 10, 4);
  near(p[2].x, 0.7); near(p[2].y, 1.5);   // left
  near(p[3].y, 0.7); near(p[3].x, 1.5);   // up
});
