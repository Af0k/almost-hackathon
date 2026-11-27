import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { CONFIG } from '../src/config.js';
import { createWindowState, isLockedForSurvivor, recordSurvivorVault } from '../src/windows.js';
import { createSurvivor, updateSurvivor, hitSurvivor } from '../src/survivor.js';

const corridor = parseMap(['####################', '#S.................#', '####################']);
const vmap = parseMap(['#####', '#...#', '##W##', '#...#', '#####']);
const near = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} vs ${b}`);

function run(s, input, map, ws, t0, secs, dt = 0.05) {
  let now = t0;
  for (let i = 0; i < Math.round(secs / dt); i++) { updateSurvivor(s, input, map, ws, now, dt); now += dt; }
  return now;
}

test('speed: run, walk, haste after hit', () => {
  const ws = createWindowState();
  let s = createSurvivor({ x: 1.5, y: 1.5 });
  run(s, { dx: 1, dy: 0 }, corridor, ws, 0, 1);
  near(s.x - 1.5, 4.0);
  assert.equal(s.running, true);
  s = createSurvivor({ x: 1.5, y: 1.5 });
  run(s, { dx: 1, dy: 0, walk: true }, corridor, ws, 0, 1);
  near(s.x - 1.5, 2.0);
  assert.equal(s.running, false);
  s = createSurvivor({ x: 1.5, y: 1.5 });
  hitSurvivor(s, 0);
  const t = run(s, { dx: 1, dy: 0 }, corridor, ws, 0, 1);
  near(s.x - 1.5, 6.6, 0.05);
  const x0 = s.x;
  run(s, { dx: 1, dy: 0 }, corridor, ws, t, 1);
  near(s.x - x0, 0.8 * 6.6 + 0.2 * 4, 0.15);
});

test('diagonal is normalised', () => {
  const m = parseMap(['#########', '#.......#', '#.......#', '#.......#', '#.......#', '#########']);
  const s = createSurvivor({ x: 1.5, y: 1.5 });
  updateSurvivor(s, { dx: 1, dy: 1 }, m, createWindowState(), 0, 0.5);
  near(Math.hypot(s.x - 1.5, s.y - 1.5), 2.0);
});

test('hits: injured then down', () => {
  const s = createSurvivor({ x: 1.5, y: 1.5 });
  assert.equal(hitSurvivor(s, 0), 'injured');
  assert.equal(hitSurvivor(s, 5), 'down');
  assert.equal(s.hasteUntil, CONFIG.HASTE_TIME);
});

test('vault takes 0.5s and moves to other side', () => {
  const ws = createWindowState();
  const s = createSurvivor({ x: 2.5, y: 1.7 });
  updateSurvivor(s, { dx: 0, dy: 1, vault: true }, vmap, ws, 0, 0.05);
  assert.ok(s.vault);
  updateSurvivor(s, { dx: 1, dy: 0 }, vmap, ws, 0.25, 0.05);
  assert.ok(s.vault);
  near(s.x, 2.5);
  updateSurvivor(s, { dx: 0, dy: 0 }, vmap, ws, 0.5, 0.05);
  assert.equal(s.vault, null);
  assert.deepEqual([s.x, s.y], [2.5, 3.5]);
  assert.equal(ws.get('2,2').length, 1);
});

test('vault needs to be near a window', () => {
  const s = createSurvivor({ x: 1.5, y: 1.5 });
  updateSurvivor(s, { dx: 0, dy: 0, vault: true }, vmap, createWindowState(), 0, 0.05);
  assert.equal(s.vault, null);
});

test('lock rule', () => {
  const ws = createWindowState();
  [0, 10, 20].forEach((t) => recordSurvivorVault(ws, 'k', t));
  assert.equal(isLockedForSurvivor(ws, 'k', 21), true);
  assert.equal(isLockedForSurvivor(ws, 'k', 49), true);
  assert.equal(isLockedForSurvivor(ws, 'k', 50), false);
  assert.equal(isLockedForSurvivor(ws, 'other', 21), false);
  const w2 = createWindowState();
  [0, 35, 70].forEach((t) => recordSurvivorVault(w2, 'k', t));
  assert.equal(isLockedForSurvivor(w2, 'k', 71), false);
});

test('locked window refuses vault', () => {
  const ws = createWindowState();
  [0, 1, 2].forEach((t) => recordSurvivorVault(ws, '2,2', t));
  const s = createSurvivor({ x: 2.5, y: 1.7 });
  updateSurvivor(s, { dx: 0, dy: 0, vault: true }, vmap, ws, 3, 0.05);
  assert.equal(s.vault, null);
  updateSurvivor(s, { dx: 0, dy: 0, vault: true }, vmap, ws, 40, 0.05);
  assert.ok(s.vault);
});

test('survivor pressed against the wall can vault', () => {
  const s = createSurvivor({ x: 2.5, y: 1.5 });
  run(s, { dx: 0, dy: 1 }, vmap, createWindowState(), 0, 1);
  updateSurvivor(s, { dx: 0, dy: 0, vault: true }, vmap, createWindowState(), 2, 0.05);
  assert.ok(s.vault);
});

test('lock resets the count', () => {
  const ws = createWindowState();
  [0, 1, 2].forEach((t) => recordSurvivorVault(ws, 'k', t));
  assert.equal(isLockedForSurvivor(ws, 'k', 31.9), true);
  recordSurvivorVault(ws, 'k', 32.1);
  assert.equal(isLockedForSurvivor(ws, 'k', 32.2), false);
  recordSurvivorVault(ws, 'k', 33);
  recordSurvivorVault(ws, 'k', 34);
  assert.equal(isLockedForSurvivor(ws, 'k', 35), true);
});

test('vault kinds: fast / medium / slow durations', () => {
  const cases = [
    [{ dx: 0, dy: 1 }, 'fast', 0.5],
    [{ dx: 1, dy: 1 }, 'medium', 0.9],
    [{ dx: 0, dy: 1, walk: true }, 'slow', 1.5],
    [{ dx: 0, dy: 0 }, 'slow', 1.5],
  ];
  for (const [inp, kind, secs] of cases) {
    const s = createSurvivor({ x: 2.5, y: 1.7 });
    updateSurvivor(s, { ...inp, vault: true }, vmap, createWindowState(), 0, 0.05);
    assert.equal(s.vault.kind, kind);
    near(s.vault.until - s.vault.start, secs, 1e-9);
  }
});

test('mid-vault the survivor is on the window tile', () => {
  const s = createSurvivor({ x: 2.5, y: 1.7 });
  const now = run(s, { dx: 0, dy: 0, vault: true }, vmap, createWindowState(), 0, 0.75);
  assert.ok(s.vault);
  assert.equal(Math.floor(s.y), 2);
  assert.equal(Math.floor(s.x), 2);
  assert.ok(now < s.vault.until);
});
