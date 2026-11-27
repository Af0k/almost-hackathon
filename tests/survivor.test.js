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

// ---- round 3, task 3: chests, items, healing ----
import { updateAction } from '../src/survivor.js';
const mkW = (opened = false) => ({ chests: [{ id: 'c0', x: 2.5, y: 1.5, opened }], ground: [], rng: () => 0 });
const hold = { dx: 0, dy: 0, walk: false, vault: false, interact: true, heal: false };
const still = { ...hold, interact: false };
const tick = (s, input, w, t0, secs) => { let now = t0, r = []; for (let i = 0; i < Math.round(secs / 0.05); i++) { const k = updateAction(s, input, w, now); if (k) r.push(k); now += 0.05; } return { now, r }; };
const sAt = (item = null, hits = 0) => Object.assign(createSurvivor({ x: 2.5, y: 1.5 }), { item, hits });
const kit = () => ({ kind: 'medkit', charges: 1 });

test('holding E for 3 s opens the chest: item from rng, chest opened', () => {
  const s = sAt(), w = mkW();
  assert.equal(tick(s, hold, w, 0, 2.9).r.length, 0); assert.equal(s.item, null);
  assert.deepEqual(tick(s, hold, w, 2.9, 0.3).r, ['chest']);
  assert.equal(s.item.kind, 'medkit'); assert.equal(w.chests[0].opened, true);
  const w2 = { ...mkW(), rng: () => 0.99 }; const s2 = sAt(); tick(s2, hold, w2, 0, 3.2);
  assert.equal(s2.item.kind, 'toolbox'); assert.equal(s2.item.charges, CONFIG.ITEM_CHARGES.toolbox);
});

test('moving, releasing E or a hit resets chest progress', () => {
  const s = sAt(), w = mkW();
  const t = tick(s, hold, w, 0, 2).now;
  const t2 = tick(s, { ...hold, dx: 1 }, w, t, 0.05); assert.equal(s.action, null);
  assert.equal(tick(s, hold, w, t2.now, 2).r.length, 0); assert.equal(s.item, null);
  const s3 = sAt(); tick(s3, hold, mkW(), 0, 2); hitSurvivor(s3, 2); assert.equal(s3.action, null);
  const s4 = sAt(), w4 = mkW(); tick(s4, hold, w4, 0, 2); tick(s4, still, w4, 2, 0.05); assert.equal(s4.action, null);
});

test('chest opens with an item in hand: old item drops beside the chest, E picks it back (swap)', () => {
  const s = sAt(kit()), w = mkW(); w.rng = () => 0.5;
  tick(s, hold, w, 0, 3.2);
  assert.equal(s.item.kind, 'flashlight'); assert.equal(w.ground.length, 1); assert.equal(w.ground[0].item.kind, 'medkit');
  assert.ok(Math.hypot(w.ground[0].x - 2.5, w.ground[0].y - 1.5) < 1);
  assert.deepEqual(tick(s, hold, w, 3.2, 1).r, [], 'still holding E: no instant pickup');
  tick(s, still, w, 4.2, 0.1);
  assert.deepEqual(tick(s, hold, w, 4.3, 0.05).r, ['pickup']);
  assert.equal(s.item.kind, 'medkit'); assert.equal(w.ground[0].item.kind, 'flashlight');
});

test('opened chest does nothing; pickup with empty hand empties the ground; far items are ignored', () => {
  const s = sAt(), w = mkW(true); assert.equal(tick(s, hold, w, 0, 5).r.length, 0); assert.equal(s.item, null);
  w.ground.push({ x: 2.9, y: 1.9, item: kit() }); tick(s, still, w, 5, 0.05);
  assert.deepEqual(tick(s, hold, w, 5.1, 0.05).r, ['pickup']); assert.equal(s.item.kind, 'medkit'); assert.equal(w.ground.length, 0);
  const far = sAt(); const w2 = mkW(true); w2.ground.push({ x: 9, y: 9, item: kit() }); tick(far, hold, w2, 0, 0.1); assert.equal(far.item, null);
});

test('heal: 10 s standing with H heals and uses the medkit; no heal when unhurt; moving interrupts', () => {
  const H = { ...still, heal: true }, w = mkW();
  const s = sAt(kit(), 1);
  assert.equal(tick(s, H, w, 0, 9.9).r.length, 0); assert.equal(s.hits, 1);
  assert.deepEqual(tick(s, H, w, 9.9, 0.2).r, ['heal']); assert.equal(s.hits, 0); assert.equal(s.item, null);
  const u = sAt(kit(), 0); tick(u, H, w, 0, 12); assert.equal(u.item.kind, 'medkit');
  const m = sAt(kit(), 1); const t = tick(m, H, w, 0, 5).now; tick(m, { ...H, dx: 1 }, w, t, 0.05);
  assert.equal(m.action, null); assert.equal(tick(m, H, w, t + 0.05, 9).r.length, 0);
  const ni = sAt({ kind: 'flashlight', charges: 2 }, 1); tick(ni, H, w, 0, 11); assert.equal(ni.hits, 1);
});

test('survivor remembers facing', () => {
  const s = createSurvivor({ x: 1.5, y: 1.5 }); assert.deepEqual(s.dir, { x: 1, y: 0 });
  updateSurvivor(s, { dx: 0, dy: 1 }, corridor, createWindowState(), 0, 0.05); assert.deepEqual(s.dir, { x: 0, y: 1 });
});

test('stride sums the distance walked and stays put while standing', () => {
  const ws = createWindowState(), s = createSurvivor({ x: 1.5, y: 1.5 });
  assert.equal(s.stride, 0);
  run(s, { dx: 1, dy: 0 }, corridor, ws, 0, 1);
  near(s.stride, 4.0);
  run(s, { dx: 0, dy: 0 }, corridor, ws, 1, 1);
  near(s.stride, 4.0);
});
