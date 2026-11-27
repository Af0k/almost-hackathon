import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { CONFIG } from '../src/config.js';
import { createHunter, canSee, updateHunter } from '../src/hunter.js';

const rng = () => 0.5;
const surv = (x, y) => ({ x, y, hits: 0, hasteUntil: 0, vault: null, running: false });
const mk = (rows, hx, hy, sx = 99, sy = 99, extra = {}) => {
  const map = parseMap(rows);
  return { map, h: createHunter({ x: hx, y: hy }), world: { map, survivor: surv(sx, sy), gens: [], noises: [], exitOpen: false, ...extra } };
};
// steps dt until secs elapsed; collects events with their time
function run(h, world, t0, secs, dt = 0.05, each) {
  const ev = []; let now = t0;
  for (let i = 0; i < Math.round(secs / dt); i++) {
    for (const e of updateHunter(h, world, now, dt, rng)) ev.push({ ...e, at: now });
    each?.(now); now += dt;
  }
  return { ev, now };
}
const hall = ['####################', '#..................#', '####################'];

test('canSee: in view, behind wall, behind back', () => {
  const { map, h } = mk(['#######', '#.....#', '#.###.#', '#.#...#', '#######'], 1.5, 1.5);
  assert.equal(canSee(h, surv(4.5, 1.5), map), true);
  assert.equal(canSee(h, surv(1.5, 3.5), map), false); // below, outside the 90 deg cone
  const b = mk(hall, 10.5, 1.5);
  assert.equal(canSee(b.h, surv(5.5, 1.5), b.map), false); // behind (faces +x)
  const w = mk(['#######', '#.....#', '#.#.#.#', '#.....#', '#######'], 1.5, 1.5);
  w.h.dir = { x: 0, y: 1 };
  assert.equal(canSee(w.h, surv(1.5, 3.5), w.map), true);
  const wall = mk(['#########', '#..#....#', '#########'], 1.5, 1.5);
  assert.equal(canSee(wall.h, surv(5.5, 1.5), wall.map), false);
  const far = mk(['#' + '.'.repeat(20) + '#'].flatMap((r) => ['#'.repeat(22), r, '#'.repeat(22)]), 1.5, 1.5);
  assert.equal(canSee(far.h, surv(15.5, 1.5), far.map), false);
});

test('sees player -> chase; loses 8 s -> search; 6 s more -> patrol', () => {
  const { h, world } = mk(hall, 1.5, 1.5, 6.5, 1.5);
  updateHunter(h, world, 0, 0.05, rng);
  assert.equal(h.state, 'chase');
  world.survivor.x = 99; // vanishes
  let { now } = run(h, world, 0.05, 7.5);
  assert.equal(h.state, 'chase');
  ({ now } = run(h, world, now, 1));
  assert.equal(h.state, 'search');
  ({ now } = run(h, world, now, 5));
  assert.equal(h.state, 'search');
  run(h, world, now, 2.5);
  assert.equal(h.state, 'patrol');
});

test('noise -> investigate to the noise point, then patrol after 4 s; radius respected', () => {
  const { h, world } = mk(hall, 1.5, 1.5, 99, 99, { noises: [{ x: 15.5, y: 1.5, t: 1, radius: 5 }] });
  updateHunter(h, world, 2, 0.05, rng);
  assert.equal(h.state, 'patrol'); // 14 tiles away, radius 5
  world.noises = [{ x: 15.5, y: 1.5, t: 3, radius: Infinity }];
  updateHunter(h, world, 3, 0.05, rng);
  assert.equal(h.state, 'investigate');
  const { now } = run(h, world, 3.05, 4);
  assert.ok(Math.abs(h.x - 15.5) < 0.2);
  assert.equal(h.state, 'investigate'); // arrived after ~3 s, still looking around
  run(h, world, now, 3.5);
  assert.equal(h.state, 'patrol');
});

test('attack: hit after windup then 2.7 s recovery; miss when player steps away', () => {
  let { h, world } = mk(hall, 1.5, 1.5, 2.2, 1.5);
  let r = run(h, world, 0, 0.4);
  const hit = r.ev.find((e) => e.type === 'hit');
  assert.ok(hit && hit.at >= 0.2 && hit.at <= 0.3, JSON.stringify(r.ev));
  const hx = h.x; const t = hit.at;
  r = run(h, world, 0.4, 2.2);
  assert.equal(h.x, hx);
  assert.equal(r.ev.length, 0);
  assert.ok(h.recoverUntil > t + 2.6 && h.recoverUntil < t + 2.8);
  ({ h, world } = mk(hall, 1.5, 1.5, 2.2, 1.5));
  updateHunter(h, world, 0, 0.05, rng);
  assert.notEqual(h.windup, null);
  world.survivor.x = 4.5; // ran away during windup
  r = run(h, world, 0.05, 0.4);
  const miss = r.ev.find((e) => e.type === 'miss');
  assert.ok(miss);
  assert.ok(Math.abs(h.recoverUntil - miss.at - CONFIG.MISS_RECOVERY) < 0.06);
});

const gmap = ['#######', '#.....#', '#..G..#', '#.....#', '#######'];
test('breaking: fixed+known -> break event after 1.8 s; blocked at max breaks / exit open / not fixed', () => {
  const cases = [[true, 0, false, true], [true, 2, false, false], [true, 0, true, false], [false, 0, false, false]];
  for (const [fixed, breaks, exitOpen, expected] of cases) {
    const { h, world } = mk(gmap, 1.5, 1.5, 99, 99, { exitOpen });
    world.gens = [{ id: 'g0', x: 3.5, y: 2.5, fixed, breaks }];
    const { ev } = run(h, world, 0, 6);
    const b = ev.filter((e) => e.type === 'break');
    assert.equal(b.length > 0, expected, JSON.stringify([fixed, breaks, exitOpen]));
    if (expected) { assert.equal(b[0].genId, 'g0'); assert.ok(h.knownFixed.has('g0')); }
  }
});

test('break only fires after standing 1.8 s', () => {
  const { h, world } = mk(gmap, 1.5, 1.5, 99, 99);
  world.gens = [{ id: 'g0', x: 3.5, y: 2.5, fixed: true, breaks: 0 }];
  let arrivedAt = null;
  const { ev } = run(h, world, 0, 4, 0.05, (now) => { if (h.breakUntil !== null && arrivedAt === null) arrivedAt = now; });
  const b = ev.find((e) => e.type === 'break');
  assert.ok(b && Math.abs(b.at - arrivedAt - 1.8) <= 0.1, JSON.stringify([ev, arrivedAt]));
});

test('unreachable noise target: back to patrol, keeps moving', () => {
  const { h, world } = mk(['##########', '#...#....#', '#.G.#.G..#', '#...#....#', '##########'], 1.5, 1.5, 99, 99,
    { noises: [{ x: 6.5, y: 2.5, t: 1, radius: Infinity }] });
  world.gens = [{ id: 'g0', x: 2.5, y: 2.5, fixed: false, breaks: 0 }];
  updateHunter(h, world, 2, 0.05, rng);
  assert.equal(h.state, 'patrol');
  const p0 = { x: h.x, y: h.y }; let moved = 0;
  run(h, world, 2.05, 5, 0.05, () => { if (h.x !== p0.x || h.y !== p0.y) moved++; });
  assert.ok(moved > 20);
});

test('unreachable gen with a reachable one: still walks around', () => {
  const { h, world } = mk(['##########', '#...#....#', '#.G.#.G..#', '#...#....#', '##########'], 1.5, 1.5);
  world.gens = [{ id: 'g0', x: 2.5, y: 2.5, fixed: false, breaks: 0 }, { id: 'g1', x: 6.5, y: 2.5, fixed: false, breaks: 0 }];
  const p0 = { x: h.x, y: h.y }; let moved = 0;
  run(h, world, 0, 5, 0.05, () => { if (h.x !== p0.x || h.y !== p0.y) moved++; });
  assert.ok(moved > 20);
  assert.equal(h.state, 'patrol');
});

test('hunter vaults a window in 1.7 s', () => {
  const { h, world } = mk(['#####', '#...#', '##W##', '#...#', '#####'], 2.5, 1.5, 2.5, 3.5, {});
  world.map.tiles[1][1] = '#'; world.map.tiles[1][3] = '#'; world.map.tiles[3][1] = '#'; world.map.tiles[3][3] = '#';
  h.dir = { x: 0, y: 1 };
  let started = null, ended = null;
  run(h, world, 0, 4, 0.05, (now) => {
    if (h.vault && started === null) started = now;
    if (!h.vault && started !== null && ended === null) ended = now;
  });
  assert.ok(started !== null && ended !== null);
  assert.ok(Math.abs(ended - started - CONFIG.VAULT_TIME_HUNTER) <= 0.1, `${ended - started}`);
  assert.ok(h.y > 2.9);
});

test('a noise landing on a window tile does not trap the hunter inside the window', () => {
  // corridor | window | corridor; noise point lies exactly on the window tile
  const { h, world } = mk(['#######', '#.....#', '###W###', '#.....#', '#######'], 3.5, 1.5);
  world.noises.push({ x: 3.5, y: 2.5, t: 0.01, radius: Infinity });
  run(h, world, 0.02, 10);
  assert.notEqual(world.map.tiles[Math.floor(h.y)][Math.floor(h.x)], 'W', `hunter stuck in window at ${h.x},${h.y}`);
});
