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

test('speed: run, walk, haste', () => {
  const ws = createWindowState();
  let s = createSurvivor({ x: 1.5, y: 1.5 });
  run(s, { dx: 1, dy: 0, run: true }, corridor, ws, 0, 1);
  near(s.x - 1.5, CONFIG.SURVIVOR_SPEED * 0.825, 0.02); // 0.8 v continuous (v*t - v*T/2); +0.025 v from 0.05 s Euler steps
  near(s.vx, CONFIG.SURVIVOR_SPEED, 0.01);
  assert.equal(s.running, true);
  s = createSurvivor({ x: 1.5, y: 1.5 });
  run(s, { dx: 1, dy: 0 }, corridor, ws, 0, 1);
  near(s.x - 1.5, CONFIG.SURVIVOR_WALK_SPEED * 0.925, 0.02); // 0.9 w continuous + 0.025 w Euler
  assert.equal(s.running, false);
  s = createSurvivor({ x: 1.5, y: 1.5 });
  hitSurvivor(s, 0);
  run(s, { dx: 1, dy: 0, run: true }, corridor, ws, 0, 1);
  near(s.vx, CONFIG.SURVIVOR_SPEED * CONFIG.HASTE_MULT, 0.01);
});

test('inertia on speed only: quick stop, instant turn that cuts speed', () => {
  const ws = createWindowState(), open = parseMap(['#########', ...Array(7).fill('#.......#'), '#########']);
  const at = (inp, secs, map = corridor) => { const s = createSurvivor({ x: map === corridor ? 10.5 : 4.5, y: map === corridor ? 1.5 : 4.5 }); s.vx = s.spd = CONFIG.SURVIVOR_SPEED; run(s, inp, map, ws, 0, secs); return s; };
  near(at({ dx: 0, dy: 0 }, 0.05).vx, CONFIG.SURVIVOR_SPEED / 2, 0.1); // stop in 0.1 s, no ice
  near(at({ dx: 0, dy: 0 }, 0.1).vx, 0, 0.01);
  near(at({ dx: -1, dy: 0, run: true }, 0.05).vx, -CONFIG.SURVIVOR_SPEED / 8, 0.01); // 180°: speed to 0, then accelerate the other way
  near(at({ dx: -1, dy: 0, run: true }, 0.4).vx, -CONFIG.SURVIVOR_SPEED, 0.01);
  const t = at({ dx: 0, dy: 1, run: true }, 0.05, open); // 90°: half speed, no sideways drift
  near(t.vx, 0, 0.01); near(t.vy, CONFIG.SURVIVOR_SPEED * 0.625, 0.01);
});

test('blocked: running into a wall leaves speed 0', () => {
  const s = createSurvivor({ x: 1.5, y: 1.5 });
  run(s, { dx: -1, dy: 0, run: true }, corridor, createWindowState(), 0, 0.5);
  assert.ok(Math.hypot(s.vx, s.vy) < 0.1);
});

test('diagonal is normalised', () => {
  const m = parseMap(['#########', '#.......#', '#.......#', '#.......#', '#.......#', '#########']);
  const s = createSurvivor({ x: 1.5, y: 1.5 });
  updateSurvivor(s, { dx: 1, dy: 1, run: true }, m, createWindowState(), 0, 0.5);
  near(Math.hypot(s.x - 1.5, s.y - 1.5), CONFIG.SURVIVOR_SPEED * 0.5);
});

test('hits: injured then down', () => {
  const s = createSurvivor({ x: 1.5, y: 1.5 });
  assert.equal(hitSurvivor(s, 0), 'injured');
  assert.equal(hitSurvivor(s, 5), 'down');
  assert.equal(s.hasteUntil, CONFIG.HASTE_TIME);
});

test('vault takes 0.5s and moves to other side', () => {
  const ws = createWindowState();
  const s = createSurvivor({ x: 2.5, y: 1.7 }); s.vy = CONFIG.SURVIVOR_SPEED; s.runup = 9;
  updateSurvivor(s, { dx: 0, dy: 1, vault: true }, vmap, ws, 0, 0.05);
  assert.ok(s.vault);
  const { sillAt, until } = s.vault;
  updateSurvivor(s, { dx: 1, dy: 0 }, vmap, ws, sillAt + 0.25, 0.05);
  assert.ok(s.vault);
  near(s.x, 2.5);
  assert.equal(until - sillAt, CONFIG.VAULT_TIME_FAST);
  updateSurvivor(s, { dx: 0, dy: 0 }, vmap, ws, until, 0.05);
  assert.equal(s.vault, null);
  assert.deepEqual([s.x, s.y], [2.5, 3.5]);
  assert.equal(ws.get('2,2').length, 1);
});

test('vault needs to be near a window', () => {
  const s = createSurvivor({ x: 1.3, y: 1.5 });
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

test('vault kinds: fast / medium / slow from real speed and angle', () => {
  const V = CONFIG.SURVIVOR_SPEED;
  const cases = [
    [0, V, 'fast', 0.5],
    [0, 0.875 * V, 'medium', 0.9],
    [0.99 * V, 0.265 * V, 'medium', 0.9], // 75 degrees off the normal
    [0, 0.5 * V, 'slow', 1.5],
    [0, 0, 'slow', 1.5],
  ];
  for (const [vx, vy, kind, secs] of cases) {
    const s = createSurvivor({ x: 2.5, y: 1.7 });
    s.vx = vx; s.vy = vy; s.runup = 9;
    updateSurvivor(s, { dx: 0, dy: 0, vault: true }, vmap, createWindowState(), 0, 0.05);
    assert.equal(s.vault.kind, kind);
    near(s.vault.until - s.vault.sillAt, secs, 1e-9); // crossing time; the approach to the sill comes on top
  }
});

test('mid-vault the survivor is on the window tile', () => {
  const s = createSurvivor({ x: 2.5, y: 1.7 });
  const early = createSurvivor({ x: 2.5, y: 1.7 }); run(early, { dx: 0, dy: 0, vault: true }, vmap, createWindowState(), 0, 0.75);
  assert.ok(early.vault && early.y < 2, `first VAULT_HOLD of it at the sill: y ${early.y}`);
  const now = run(s, { dx: 0, dy: 0, vault: true }, vmap, createWindowState(), 0, 1.1);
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
  assert.equal(s2.item.kind, 'toolbox'); assert.equal(s2.item.rarity, 2); assert.equal(s2.item.charges, CONFIG.ITEM_CHARGES.toolbox[2]);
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

test('heal: 10 s standing with H heals and uses the medkit; no heal when unhurt; movement keys do not interrupt while H is held; let go keeps the progress', () => {
  const H = { ...still, heal: true }, w = mkW();
  const s = sAt(kit(), 1);
  assert.equal(tick(s, H, w, 0, 9.9).r.length, 0); assert.equal(s.hits, 1);
  assert.deepEqual(tick(s, H, w, 9.9, 0.2).r, ['heal']); assert.equal(s.hits, 0); assert.equal(s.item, null);
  const u = sAt(kit(), 0); tick(u, H, w, 0, 12); assert.equal(u.item.kind, 'medkit');
  const m = sAt(kit(), 1); let t = tick(m, H, w, 0, 5).now; t = tick(m, { ...H, dx: 1 }, w, t, 0.05).now;
  assert.equal(m.action?.kind, 'heal', 'a movement key with H held does not cancel'); t = tick(m, still, w, t, 0.05).now;
  assert.equal(m.action, null, 'let go of H: paused'); assert.deepEqual(tick(m, H, w, t, 5).r, ['heal'], 'the rest takes the remaining ~5 s');
  const ni = sAt({ kind: 'flashlight', charges: 2 }, 1); tick(ni, H, w, 0, 11); assert.equal(ni.hits, 1);
});

test('survivor remembers facing', () => {
  const s = createSurvivor({ x: 1.5, y: 1.5 }); assert.deepEqual(s.dir, { x: 1, y: 0 });
  updateSurvivor(s, { dx: 0, dy: 1 }, corridor, createWindowState(), 0, 0.05); assert.deepEqual(s.dir, { x: 0, y: 1 });
});

test('stride sums the distance walked and stays put while standing', () => {
  const ws = createWindowState(), s = createSurvivor({ x: 1.5, y: 1.5 });
  assert.equal(s.stride, 0);
  run(s, { dx: 1, dy: 0, run: true }, corridor, ws, 0, 1);
  near(s.stride, CONFIG.SURVIVOR_SPEED * 0.825, 0.02);
  run(s, { dx: 0, dy: 0 }, corridor, ws, 1, 1); // coasts 0.1 more while braking (stop 0.1 s)
  near(s.stride, CONFIG.SURVIVOR_SPEED * 0.85, 0.02);
  run(s, { dx: 0, dy: 0 }, corridor, ws, 2, 1);
  near(s.stride, CONFIG.SURVIVOR_SPEED * 0.85, 0.02);
});

test('fast vault keeps momentum for a moment after the body hits the window', () => {
  const m = parseMap(['#####', '#...#', '#...#', '#...#', '#...#', '#...#', '##W##', '#...#', '#####']);
  const kindAfter = (late) => {
    const s = createSurvivor({ x: 2.5, y: 1.5 }), ws = createWindowState(); let now = 0, stuck = null;
    for (let i = 0; i < 300 && !s.vault; i++) {
      const press = stuck !== null && now - stuck >= late - 1e-9;
      updateSurvivor(s, { dx: 0, dy: 1, run: true, vault: press }, m, ws, now, 1 / 60); now += 1 / 60;
      if (stuck === null && Math.hypot(s.vx, s.vy) < 0.1) stuck = now;
    }
    return s.vault?.kind;
  };
  assert.equal(kindAfter(0.1), 'fast');
  assert.equal(kindAfter(0.5), 'slow');
});

// vault zone: depth 1.5 along the crossing axis, side 1.0 along the wall; body snaps to the sill first
const tryVault = (x, y, vx = 0, vy = 0) => {
  const s = createSurvivor({ x, y }); s.vx = vx; s.vy = vy; s.runup = 9; // a long run-up unless a test says otherwise
  updateSurvivor(s, { dx: 0, dy: 0, vault: true }, vmap, createWindowState(), 0, 0.05);
  return s;
};

test('vault zone: starts from a corner, not outside it', () => {
  assert.ok(tryVault(2.5 + 0.9, 2.5 - 1.2).vault);
  assert.ok(tryVault(2.5 - 0.9, 2.5 + 1.2).vault);
  assert.equal(tryVault(2.5 + 1.2, 2.5 - 1.2).vault, null);
  assert.equal(tryVault(2.5, 2.5 - 1.7).vault, null);
});

test('vault zone: slides to the sill, then crosses; never inside a wall', () => {
  const s = tryVault(3.4, 1.3);
  const v = s.vault, snap = v.sillAt;
  near(v.sill.x, 2.5); near(v.sill.y, 1.95);
  updateSurvivor(s, { dx: 0, dy: 0 }, vmap, createWindowState(), snap / 2, 0.05);
  assert.ok(s.x < 3.4 && s.x > 2.5 && s.y > 1.3 && s.y < 1.95);
  updateSurvivor(s, { dx: 0, dy: 0 }, vmap, createWindowState(), snap, 0.05);
  near(s.x, 2.5); near(s.y, 1.95);
  updateSurvivor(s, { dx: 0, dy: 0 }, vmap, createWindowState(), v.until, 0.05);
  assert.deepEqual([s.x, s.y], [2.5, 3.5]);
});

test('vault zone: run from 1.4 away is fast, a keyboard diagonal (45 degrees) too, 75 degrees is medium', () => {
  assert.equal(tryVault(2.5, 1.1, 0, 4).vault.kind, 'fast');
  assert.equal(tryVault(2.5, 1.1, 2.83, 2.83).vault?.kind, 'fast');
  assert.equal(tryVault(2.5, 1.1, 3.86, 1.035).vault?.kind, 'medium');
});

test('running diagonally into a wall slides along it (DBD), does not stick', () => {
  const m = parseMap(['####################', '#..................#', '#..................#', '####################']);
  const s = createSurvivor({ x: 2.5, y: 1.5 });
  run(s, { dx: 1, dy: -1, run: true }, m, createWindowState(), 0, 1); // pressed into the top wall
  assert.ok(s.x - 2.5 > 0.6 * CONFIG.SURVIVOR_SPEED * Math.SQRT1_2, `slid only ${(s.x - 2.5).toFixed(2)}`);
});

test('fast vault from the zone edge: approach at running speed, then exactly VAULT_TIME_FAST', () => {
  const v = tryVault(2.5, 1.0, 0, CONFIG.SURVIVOR_SPEED).vault;
  assert.equal(v.kind, 'fast');
  near(v.sillAt - v.start, 0.95 / CONFIG.SURVIVOR_SPEED, 1e-9);
  near(v.until - v.sillAt, CONFIG.VAULT_TIME_FAST, 1e-9);
  const s = createSurvivor({ x: 2.5, y: 1.0 }), ws = createWindowState(); s.vy = CONFIG.SURVIVOR_SPEED; s.runup = 9;
  let now = 0, px = s.x, py = s.y, worst = 0;
  updateSurvivor(s, { dx: 0, dy: 0, vault: true }, vmap, ws, now, 0.02);
  for (now = 0.02; s.vault; now += 0.02) { updateSurvivor(s, { dx: 0, dy: 0 }, vmap, ws, now, 0.02); worst = Math.max(worst, Math.hypot(s.x - px, s.y - py) / 0.02); px = s.x; py = s.y; }
  assert.ok(worst <= 1.55 / (CONFIG.VAULT_TIME_FAST * (1 - CONFIG.VAULT_HOLD)) * 1.05, `peak ${worst}`); // no jump: at most the through-the-window pace after VAULT_HOLD at the sill
});

test('fast vault pressed at the sill keeps VAULT_TIME_FAST', () => {
  const v = tryVault(2.5, 1.95, 0, CONFIG.SURVIVOR_SPEED).vault;
  near(v.until - v.start, CONFIG.VAULT_TIME_FAST, 1e-9);
});

test('medium and slow vaults add the approach at walking pace to their crossing time', () => {
  const m = tryVault(2.5, 1.0, 3.86, 1.035).vault, sl = tryVault(2.5, 1.0).vault, w = createSurvivor({ x: 0, y: 0 }).walkSpeed;
  near(m.until - m.sillAt, CONFIG.VAULT_TIME_MEDIUM, 1e-9); assert.ok(m.sillAt - m.start <= 0.95 / w + 1e-9);
  near(sl.until - sl.sillAt, CONFIG.VAULT_TIME_SLOW, 1e-9); near(sl.sillAt - sl.start, 0.95 / w, 1e-9);
});

test('vault turns the survivor along the jump, and keys cannot turn him during it', () => {
  const s = createSurvivor({ x: 2.5, y: 1.7 }); s.dir = { x: 1, y: 0 };
  updateSurvivor(s, { dx: 0, dy: 0, vault: true }, vmap, createWindowState(), 0, 0.05);
  assert.ok(s.vault);
  near(s.dir.x, 0); near(s.dir.y, 1);
  updateSurvivor(s, { dx: -1, dy: 0 }, vmap, createWindowState(), 0.1, 0.05);
  near(s.dir.x, 0); near(s.dir.y, 1);
});

test('fast vault counts the run-up: a long run ending at the sill is fast, a short dash next to it is medium', () => {
  const big = parseMap(['#######', '#.....#', '#.....#', '#.....#', '#.....#', '###W###', '#.....#', '#######']);
  const runTo = (x, y, dx, dy, until) => {
    const s = createSurvivor({ x, y }); let now = 0;
    while (!until(s)) { updateSurvivor(s, { dx, dy, run: true }, big, createWindowState(), now, 0.05); now += 0.05; }
    updateSurvivor(s, { dx, dy, run: true, vault: true }, big, createWindowState(), now, 0.05);
    return s.vault?.kind;
  };
  assert.equal(runTo(3.5, 1.5, 0, 1, (s) => s.y >= 4.6), 'fast', 'ran 3 tiles straight, pressed at the sill');
  assert.equal(runTo(1.5, 2.5, 1, 1, (s) => s.y >= 4.4), 'fast', 'a long keyboard diagonal');
  const s = createSurvivor({ x: 3.5, y: 4.6 }); s.vx = 0; s.vy = CONFIG.SURVIVOR_SPEED; s.runup = 0.1;
  updateSurvivor(s, { dx: 0, dy: 1, run: true, vault: true }, big, createWindowState(), 0, 0.05);
  assert.equal(s.vault?.kind, 'medium', 'full speed but no run-up: just came round a corner');
});

test('haste speeds up walking too: Shift released during a sprint still walks HASTE_MULT faster', () => {
  const s = createSurvivor({ x: 1.5, y: 1.5 }); s.hasteUntil = 99;
  run(s, { dx: 1, dy: 0, run: false }, corridor, createWindowState(), 0, 1);
  near(s.spd, CONFIG.SURVIVOR_WALK_SPEED * CONFIG.HASTE_MULT, 1e-6);
  s.hasteUntil = 0;
  run(s, { dx: 1, dy: 0, run: false }, corridor, createWindowState(), 1, 1);
  near(s.spd, CONFIG.SURVIVOR_WALK_SPEED, 1e-6);
});

test('chest rarity: 60/30/10 odds, Treasure Hunter 25/40/35', () => {
  const rar = (roll, perks) => { const s = sAt(), seq = [0, roll]; tick(s, hold, { ...mkW(), perks, rng: () => seq.shift() ?? 0 }, 0, 3.2); return s.item.rarity; };
  const none = new Set(), tr = new Set(['treasure']);
  assert.deepEqual([0.59, 0.61, 0.89, 0.91, 0.95].map((r) => rar(r, none)), [0, 1, 1, 2, 2]);
  assert.deepEqual([0.2, 0.26, 0.64, 0.66, 0.7].map((r) => rar(r, tr)), [0, 1, 1, 2, 2]);
});

test('rare medkit heals in 8.5 s; swap keeps rarity', () => {
  const s = sAt({ kind: 'medkit', rarity: 1, charges: 1 }, 1), w = mkW();
  assert.equal(tick(s, { heal: true }, w, 0, 8.4).r.length, 0);
  assert.deepEqual(tick(s, { heal: true }, w, 8.4, 0.2).r, ['heal']);
  const s2 = sAt({ kind: 'toolbox', rarity: 2, charges: 5 }), w2 = { ...mkW(true), ground: [{ x: 2.5, y: 1.5, item: { kind: 'medkit', rarity: 1, charges: 1 } }] };
  tick(s2, { interact: true }, w2, 0, 0.1);
  assert.equal(s2.item.rarity, 1); assert.equal(w2.ground[0].item.rarity, 2);
});
