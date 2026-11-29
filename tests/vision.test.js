import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { visibilityPolygon, peekPolygons, peekEyes } from '../src/vision.js';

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

// point in polygon (even-odd)
const inside = (poly, p) => poly.reduce((c, a, i) => { const b = poly[(i + 1) % poly.length]; return c ^ ((a.y > p.y) !== (b.y > p.y) && p.x < a.x + (b.x - a.x) * (p.y - a.y) / (b.y - a.y)); }, 0) === 1;
const seen = (m, from, p) => peekPolygons(m, from, 10, 360).some((q) => inside(q, p));
test('peek sees around a thin-wall corner; far walls still hide', () => {
  const m = parseMap(rows({ 14: { 13: '#' }, 15: { 13: '#' }, 16: { 13: '#' } })); // thin wall column x=13, y 14.3..16.7
  const sv = { x: 12.5, y: 16.5 };
  assert.equal(inside(visibilityPolygon(m, sv, 10, 360), { x: 15, y: 16.9 }), false); // hidden from the centre alone
  assert.equal(seen(m, sv, { x: 15, y: 16.9 }), true);
  const far = parseMap(rows({ 16: { 17: '#', 18: '#', 19: '#' }, 15: { 17: '#', 18: '#', 19: '#' }, 17: { 17: '#', 18: '#', 19: '#' } }));
  assert.equal(seen(far, { x: 10.5, y: 16.5 }, { x: 22.5, y: 16.5 }), false);
});
test('a peek point never ends inside a wall', () => {
  // an eye point inside a wall would give a collapsed polygon (every vertex at the eye); the +x eye must stop before the wall
  const polys = peekPolygons(parseMap(rows({ 16: { 13: '#' } })), { x: 12.5, y: 16.5 }, 10, 8);
  for (const poly of polys) assert.ok(poly.some((q) => Math.hypot(q.x - poly[0].x, q.y - poly[0].y) > 1));
});
test('eye points move continuously: 0.01 tile of body travel moves each eye by <= 0.02', () => {
  const m = parseMap(rows({ 16: { 13: '#' } })); // wall ahead in +x, walls all around
  for (let x = 11.5; x < 13; x += 0.01) {
    const a = peekEyes(m, { x, y: 16.5 }), b = peekEyes(m, { x: x + 0.01, y: 16.5 });
    a.forEach((p, i) => assert.ok(Math.hypot(p.x - b[i].x, p.y - b[i].y) <= 0.0201, `eye ${i} jumped at x=${x}`));
  }
});

test('a NaN angle ends the rays instead of hanging the frame', () => {
  const map = parseMap(['#####', '#...#', '#####']);
  assert.equal(visibilityPolygon(map, { x: 2.5, y: 1.5 }, 5, 4, NaN, 1).length, 5);
});
