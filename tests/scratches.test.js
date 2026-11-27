import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { CONFIG } from '../src/config.js';
import { createGame, step } from '../src/game.js';

const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const map = parseMap(['#'.repeat(42), '#S' + '.'.repeat(38) + 'GH#', '#' + '.'.repeat(39) + 'E#', '#'.repeat(42)]);
const tasks = Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, buggy: `b${i}`, level: Math.floor(i / 3) + 1 }));
const mk = (perks = []) => { const g = createGame({ map, tasks, perks, rng: mulberry32(7) }); g.survivor.x = 2; g.survivor.y = 1.5; g.hunter.x = 40; g.hunter.y = 2.5; return g; };
const go = (g, run, secs, dx = 1) => { for (let i = 0; i < Math.round(secs / 0.05); i++) step(g, { dx, dy: 0, run, vault: false, editorGenId: null }, 0.05); };

test('running lays marks by distance, walking and standing none', () => {
  const g = mk(); go(g, true, 2);
  const dist = g.survivor.x - 2;
  assert.ok(Math.abs(g.scratches.length - dist / CONFIG.SCRATCH_STEP) <= 1, `${g.scratches.length} vs ${dist}`);
  const w = mk(); go(w, false, 2); assert.equal(w.scratches.length, 0);
  const i = mk(); go(i, true, 1, 0); assert.equal(i.scratches.length, 0);
});

test('running pressed into a wall lays nothing', () => {
  const g = mk(); g.survivor.x = 40.6; go(g, true, 0.3); const n = g.scratches.length;
  go(g, true, 2); assert.equal(g.scratches.length, n);
});

test('lines lie in the strip and all colours occur', () => {
  const g = mk(); go(g, true, 6);
  assert.ok(g.scratches.length >= 20);
  const cols = new Set();
  for (const m of g.scratches) for (const l of m.lines) {
    cols.add(l.c);
    for (const [x, y] of [[l.x0, l.y0], [l.x1, l.y1]]) assert.ok(Math.abs(y - m.y) <= CONFIG.SCRATCH_WIDTH / 2 + 0.3 + 1e-9);
  }
  assert.deepEqual([...cols].sort(), [0, 1, 2]);
});

test('marks expire after 10 s, after 5 s with lightFoot', () => {
  for (const [perks, life] of [[[], 10], [['lightFoot'], 5]]) {
    const g = mk(perks); go(g, true, 0.5);
    const t0 = g.scratches[0].t;
    g.survivor.x = 20; g.survivor.vx = 0;
    while (g.now < t0 + life - 0.2) go(g, false, 0.05);
    assert.ok(g.scratches.some((m) => m.t === t0), `alive ${life}`);
    while (g.now < t0 + life + 0.1) go(g, false, 0.05);
    assert.ok(!g.scratches.some((m) => m.t === t0), `gone ${life}`);
  }
});
