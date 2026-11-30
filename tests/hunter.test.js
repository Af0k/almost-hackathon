import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap, findPath, hasLineOfSight, canWalk } from '../src/map.js';
import { CONFIG } from '../src/config.js';
import { createHunter, canSee, updateHunter, aimPoint, blindHunter } from '../src/hunter.js';
import { MAP_ROWS } from '../src/map-data.js';
import { createGame } from '../src/game.js';

const rng = () => 0.5;
const surv = (x, y) => ({ x, y, hits: 0, hasteUntil: 0, vault: null, running: true }); // running: in a chase he hears him (CHASE_HEAR_RADIUS)
const mk = (rows, hx, hy, sx = 99, sy = 99, extra = {}) => {
  const map = parseMap(rows);
  return { map, h: createHunter({ x: hx, y: hy }), world: { map, survivor: surv(sx, sy), gens: [], noises: [], powered: false, ...extra } };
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
// tests written for an instant hunter: teleporting fixtures, one-tick reactions
const instant = (fn) => () => { const r = CONFIG.HUNTER_REACTION; CONFIG.HUNTER_REACTION = 0; try { fn(); } finally { CONFIG.HUNTER_REACTION = r; } };
const hall = ['####################', '#..................#', '####################'];

const palletRoom = ['#########', '#.......#', '#.......#', '##D#W####', '#.......#', '#.......#', '#.......#', '#########'];
const chaseAt = (h, s) => Object.assign(h, { state: 'chase', lastSeen: { x: s.x, y: s.y }, lastSeenAt: 0, face: { x: 0, y: 1 } });

test('breaks a dropped pallet beside him rather than walking round through a window', () => {
  const { h, world } = mk(palletRoom, 2.5, 2.5, 2.5, 6.4);
  chaseAt(h, world.survivor);
  const { ev } = run(h, world, 0, 3.5);
  assert.ok(!ev.some((e) => e.type === 'hunterVault'), JSON.stringify(ev));
  assert.ok(ev.some((e) => e.type === 'palletBreak' && e.x === 2.5 && e.y === 3.5), JSON.stringify(ev));
});

test('a survivor hopping the same dropped pallet in a short loop: on the second hop he goes and breaks it', () => {
  const { h, world, map } = mk(MAP_ROWS, 27.5, 12.5, 26.5, 9.7); // real map: pallet (26,8), loop round the block to its right
  map.tiles[8][26] = 'D';
  const s = world.survivor, A = { x: 26.5, y: 7.3 }, B = { x: 26.5, y: 9.7 }, side = (p) => p.y < 8.5;
  chaseAt(h, s); h.face = { x: 0, y: -1 };
  let hops = 0, broke = null, now = 0;
  for (let i = 0; i < 600 && !broke; i++, now += 0.05) {
    if (s.vault && now >= s.vault.until) { Object.assign(s, s.vault.to); s.vault = null; }
    if (!s.vault && side(h) === side(s) && Math.hypot(h.x - s.x, h.y - s.y) < 3) { // he comes round: hop back
      s.vault = { from: { x: s.x, y: s.y }, to: side(s) ? B : A, start: now, sillAt: now, until: now + CONFIG.PALLET_VAULT_TIME_FAST, kind: 'fast', pallet: true, key: '26,8' }; hops++;
    }
    if (s.vault) { const k = Math.min(1, (now - s.vault.start) / CONFIG.PALLET_VAULT_TIME_FAST); s.x = s.vault.from.x + (s.vault.to.x - s.vault.from.x) * k; s.y = s.vault.from.y + (s.vault.to.y - s.vault.from.y) * k; }
    for (const e of updateHunter(h, world, now, 0.05, rng)) if (e.type === 'palletBreak') broke = { ...e, hops };
  }
  assert.ok(broke && broke.x === 26.5 && broke.y === 8.5 && broke.hops <= 3, `hops ${hops}, broke ${JSON.stringify(broke)}`);
});

test('canSee: in view, behind wall, behind back', () => {
  const { map, h } = mk(['#######', '#.....#', '#.###.#', '#.#...#', '#######'], 1.5, 1.5);
  assert.equal(canSee(h, surv(4.5, 1.5), map), true);
  assert.equal(canSee(h, surv(1.5, 3.5), map), false); // below, outside the 90 deg cone
  const b = mk(hall, 10.5, 1.5);
  assert.equal(canSee(b.h, surv(5.5, 1.5), b.map), false); // behind (faces +x)
  const w = mk(['#######', '#.....#', '#.#.#.#', '#.....#', '#######'], 1.5, 1.5);
  w.h.face = { x: 0, y: 1 };
  assert.equal(canSee(w.h, surv(1.5, 3.5), w.map), true);
  const wall = mk(['#########', '#..#....#', '#########'], 1.5, 1.5);
  assert.equal(canSee(wall.h, surv(5.5, 1.5), wall.map), false);
  const far = mk(['#' + '.'.repeat(20) + '#'].flatMap((r) => ['#'.repeat(22), r, '#'.repeat(22)]), 1.5, 1.5);
  assert.equal(canSee(far.h, surv(15.5, 1.5), far.map), false);
});

test('sees player -> chase; loses him -> search once at the last-seen spot; then patrol within SEARCH_TIME', () => {
  const { h, world } = mk(hall, 1.5, 1.5, 6.5, 1.5);
  updateHunter(h, world, 0, 0.05, rng);
  assert.equal(h.state, 'chase');
  world.survivor.x = 99; // vanishes
  let { now } = run(h, world, 0.05, 0.5);
  assert.equal(h.state, 'chase'); // still walking to the last-seen spot
  ({ now } = run(h, world, now, 5 / CONFIG.HUNTER_SPEED + 0.5));
  assert.equal(h.state, 'search');
  run(h, world, now, CONFIG.SEARCH_TIME);
  assert.equal(h.state, 'patrol');
});

test('noise -> investigate to the noise point, then patrol after 4 s; radius respected', () => {
  const { h, world } = mk(hall, 1.5, 1.5, 99, 99, { noises: [{ x: 15.5, y: 1.5, t: 1, radius: 5 }] });
  updateHunter(h, world, 2, 0.05, rng);
  assert.equal(h.state, 'patrol'); // 14 tiles away, radius 5
  world.noises = [{ x: 15.5, y: 1.5, t: 3, radius: Infinity }];
  updateHunter(h, world, 3, 0.05, rng);
  assert.equal(h.state, 'investigate');
  const { now } = run(h, world, 3.05, 14 / CONFIG.HUNTER_SPEED + 0.5); // travel time + margin
  assert.ok(Math.abs(h.x - 15.5) < 0.2);
  assert.equal(h.state, 'investigate'); // arrived, still looking around
  run(h, world, now, 4); // the 4 s look ends
  assert.equal(h.state, 'patrol');
});

test('lunge: moves during the attack and hits a standing survivor', () => {
  const { h, world } = mk(hall, 1.5, 1.5, 3.7, 1.5); // 2.2 < 2.5
  const { ev } = run(h, world, 0, 2); // 2 s: the recovery creep at 25% speed has ended by then (no slide: he drops to it at once)
  const hit = ev.find((e) => e.type === 'hit');
  assert.ok(hit && hit.at <= CONFIG.LUNGE_TIME + 0.05, JSON.stringify(ev));
  assert.ok(h.x > 2.5); // did not stand still
  assert.ok(h.recoverUntil - hit.at > 2.6 && h.recoverUntil - hit.at < 2.8);
  const hx = h.x;
  const r = run(h, world, 2, 1, 0.05);
  assert.equal(h.x, hx); assert.equal(r.ev.length, 0);
});

test('lunge: hasted survivor fleeing from lunge range is missed', () => {
  const { h, world } = mk(hall, 1.5, 1.5, 1.5 + CONFIG.LUNGE_RANGE, 1.5);
  const v = CONFIG.SURVIVOR_SPEED * CONFIG.HASTE_MULT;
  const { ev } = run(h, world, 0, CONFIG.LUNGE_TIME + 0.1, 0.05, () => { world.survivor.x += v * 0.05; });
  const miss = ev.find((e) => e.type === 'miss');
  assert.ok(miss && !ev.some((e) => e.type === 'hit'));
  assert.ok(Math.abs(h.recoverUntil - miss.at - CONFIG.MISS_RECOVERY) < 0.06);
});

test('lunge: hits through a window, not through a wall', () => {
  // survivor on the far side of a window tile, 1.0 away through it: sight ignores W, so hit
  const w = mk(['#####', '#...#', '##W##', '#...#', '#####'], 2.5, 1.5, 2.5, 2.5);
  w.world.map.tiles[1][1] = '#'; w.world.map.tiles[1][3] = '#'; w.world.map.tiles[3][1] = '#'; w.world.map.tiles[3][3] = '#';
  w.h.dir = w.h.face = { x: 0, y: 1 };
  assert.ok(run(w.h, w.world, 0, 0.6).ev.some((e) => e.type === 'hit'));
  // survivor behind a wall at distance <= 1.0: the wall blocks the blow
  const c = mk(['#####', '#.#.#', '#.#.#', '#.#.#', '#####'], 1.9, 2.5, 2.9, 2.5); // survivor 1.0 away behind a thin wall
  c.h.dir = c.h.face = { x: 1, y: 0 };
  c.h.lunge = { until: 0.5 };
  const { ev } = run(c.h, c.world, 0, 0.6);
  assert.ok(ev.some((e) => e.type === 'miss') && !ev.some((e) => e.type === 'hit'), JSON.stringify(ev));
});

test('lunge into a wall ends at once with a bump, the usual miss recovery after it (DBD M1)', () => {
  const c = mk(['#####', '#.#.#', '#.#.#', '#.#.#', '#####'], 1.9, 2.5, 2.9, 2.5); // survivor behind a thin wall
  c.h.dir = c.h.face = { x: 1, y: 0 }; c.h.lunge = { until: 0.7 };
  const miss = run(c.h, c.world, 0, 0.8).ev.find((e) => e.type === 'miss');
  assert.ok(miss?.bump && miss.at <= 0.2, JSON.stringify(miss));
  assert.ok(Math.abs(c.h.recoverUntil - miss.at - CONFIG.MISS_RECOVERY) < 1e-6);
});

test('lunge: chasing a survivor who runs straight away at SURVIVOR_SPEED lands a hit', () => {
  const rows = ['#'.repeat(60), '#' + '.'.repeat(58) + '#', '#'.repeat(60)];
  const { h, world } = mk(rows, 1.5, 1.5, 9.5, 1.5);
  world.survivor.vx = CONFIG.SURVIVOR_SPEED;
  const { ev } = run(h, world, 0, 30, 0.05, () => { world.survivor.x += CONFIG.SURVIVOR_SPEED * 0.05; });
  assert.ok(ev.some((e) => e.type === 'hit'), JSON.stringify(ev.slice(0, 3)));
});

test('direct chase: straight line to a visible survivor', () => {
  const rows = ['#'.repeat(12), ...Array(6).fill('#' + '.'.repeat(10) + '#'), '#'.repeat(12)];
  const { h, world } = mk(rows, 1.5, 1.5, 6.5, 4.5);
  h.dir = h.face = { x: 5 / Math.hypot(5, 3), y: 3 / Math.hypot(5, 3) };
  updateHunter(h, world, 0, 0.05, rng);
  const dx = h.x - 1.5, dy = h.y - 1.5;
  assert.ok(dx > 0 && Math.abs(dx / dy - 5 / 3) < 0.01, `${dx},${dy}`);
});

test('smoothed path reaches a target around a corner in time', () => {
  const rows = ['##########', '#........#', '#........#', '#..#######', '#..#######', '#..#######', '##########'];
  const { h, world } = mk(rows, 7.5, 1.5, 99, 99, { noises: [{ x: 1.5, y: 5.5, t: 1, radius: Infinity }] });
  const len = findPath(world.map, h, { x: 1.5, y: 5.5 }).length;
  let at = null;
  run(h, world, 2, 20, 0.05, (now) => { if (at === null && Math.hypot(h.x - 1.5, h.y - 5.5) < 0.3) at = now - 2; });
  assert.ok(at !== null && at <= len / CONFIG.HUNTER_SPEED + 1, `${at} vs ${len / CONFIG.HUNTER_SPEED + 1}`);
});

test('search: runs on to the point ahead (no walk back to the last seen point), then a hidden tile, then patrol', instant(() => {
  const pillar = '#' + '.'.repeat(6) + '###' + '.'.repeat(3) + '#'; // hides the cells behind it
  const open = '#' + '.'.repeat(12) + '#';
  const rows = ['#'.repeat(14), open, pillar, pillar, open, '#'.repeat(14)];
  const { h, world } = mk(rows, 1.5, 1.5, 5.5, 1.5);
  updateHunter(h, world, 0, 0.05, rng);
  world.survivor.x = 5.7; updateHunter(h, world, 0.05, 0.05, rng);
  assert.ok(h.lastSeenDir && h.lastSeenDir.x > 0.99);
  const L = { ...h.lastSeen };
  world.survivor.x = 99;
  let now = 0.1, tAt = null, aheadAt = null, hiddenAt = null, searchStart = null, back = null;
  for (let i = 0; i < 800; i++, now += 0.05) {
    updateHunter(h, world, now, 0.05, rng);
    if (h.state === 'search' && searchStart === null) searchStart = now;
    if (h.state === 'search') {
      if (Math.hypot(h.x - L.x, h.y - L.y) < 0.3) tAt = now; // must not happen: he already ran past it
      if (aheadAt === null && Math.hypot(h.x - (L.x + CONFIG.SEARCH_AHEAD), h.y - L.y) < 1.0) aheadAt = now;
      else if (aheadAt !== null && hiddenAt === null && !hasLineOfSight(world.map, L, h)) hiddenAt = now;
    } else if (searchStart !== null) { back = now; break; }
  }
  assert.ok(tAt === null && aheadAt && hiddenAt, JSON.stringify([tAt, aheadAt, hiddenAt]));
  assert.equal(h.state, 'patrol');
  assert.ok(back - searchStart <= CONFIG.SEARCH_TIME + 0.1, `${back - searchStart}`);
}));

const gmap = ['#######', '#.....#', '#..G..#', '#.....#', '#######'];
test('breaking: stage 1–2 known gen -> break event after 1.8 s; blocked at stage 0/3, regressing, max breaks, exit open', () => {
  const cases = [[1, 0, false, false, true], [2, 0, false, false, true], [0, 0, false, false, false], [3, 0, false, false, false],
    [2, 0, true, false, false], [2, 2, false, false, false], [2, 0, false, true, false]];
  for (const [stage, breaks, regressing, powered, expected] of cases) {
    const { h, world } = mk(gmap, 1.5, 1.5, 99, 99, { powered });
    world.gens = [{ id: 'g0', x: 3.5, y: 2.5, stage, fixed: stage === 3, breaks, regressing }];
    const { ev } = run(h, world, 0, 6);
    const b = ev.filter((e) => e.type === 'break');
    assert.equal(b.length > 0, expected, JSON.stringify([stage, breaks, regressing, powered]));
    if (expected) { assert.equal(b[0].genId, 'g0'); assert.ok(h.knownGens.has('g0')); }
  }
});

test('break only fires after standing 1.8 s', () => {
  const { h, world } = mk(gmap, 1.5, 1.5, 99, 99);
  world.gens = [{ id: 'g0', x: 3.5, y: 2.5, stage: 2, fixed: false, breaks: 0, regressing: false }];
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
  const { h, world } = mk(['#####', '#...#', '##W##', '#...#', '#####'], 2.5, 1.5, 99, 99, { noises: [{ x: 2.5, y: 3.5, t: 0.01, radius: Infinity }] });
  world.map.tiles[1][1] = '#'; world.map.tiles[1][3] = '#'; world.map.tiles[3][1] = '#'; world.map.tiles[3][3] = '#';
  h.dir = h.face = { x: 0, y: 1 };
  let started = null, ended = null;
  run(h, world, 0, 4, 0.05, (now) => {
    if (h.vault && started === null) started = now;
    if (!h.vault && started !== null && ended === null) ended = now;
  });
  assert.ok(started !== null && ended !== null);
  assert.ok(Math.abs(ended - started - CONFIG.VAULT_TIME_HUNTER) <= 0.1, `${ended - started}`);
  assert.ok(h.y > 2.9);
});

test('hunter vault start pushes exactly one hunterVault event', () => {
  const { h, world } = mk(['#####', '#...#', '##W##', '#...#', '#####'], 2.5, 1.5, 99, 99, { noises: [{ x: 2.5, y: 3.5, t: 0.01, radius: Infinity }] });
  world.map.tiles[1][1] = '#'; world.map.tiles[1][3] = '#'; world.map.tiles[3][1] = '#'; world.map.tiles[3][3] = '#';
  h.dir = h.face = { x: 0, y: 1 };
  assert.equal(run(h, world, 0, 4).ev.filter((e) => e.type === 'hunterVault').length, 1);
});

test('a noise landing on a window tile does not trap the hunter inside the window', () => {
  // corridor | window | corridor; noise point lies exactly on the window tile
  const { h, world } = mk(['#######', '#.....#', '###W###', '#.....#', '#######'], 3.5, 1.5);
  world.noises.push({ x: 3.5, y: 2.5, t: 0.01, radius: Infinity });
  run(h, world, 0.02, 10);
  assert.notEqual(world.map.tiles[Math.floor(h.y)][Math.floor(h.x)], 'W', `hunter stuck in window at ${h.x},${h.y}`);
});

test('lunge hits a survivor standing behind a window within hit range of the window', () => {
  const w = mk(['#####', '#...#', '##W##', '#...#', '#####'], 2.5, 1.5, 2.5, 3.3);
  w.world.map.tiles[1][1] = '#'; w.world.map.tiles[1][3] = '#'; w.world.map.tiles[3][1] = '#'; w.world.map.tiles[3][3] = '#';
  w.h.dir = w.h.face = { x: 0, y: 1 };
  w.h.lunge = { until: CONFIG.LUNGE_TIME };
  assert.ok(run(w.h, w.world, 0, 2).ev.some((e) => e.type === 'hit'));
  assert.ok(w.h.y < 2, 'hunter body stays on its side of the window');
});

test('investigate with a target on a window tile finishes and leaves investigate', () => {
  const { h, world } = mk(['#######', '#.....#', '###W###', '#.....#', '#######'], 3.5, 1.5);
  world.noises.push({ x: 3.5, y: 2.5, t: 0.01, radius: Infinity });
  run(h, world, 0.02, 30);
  assert.notEqual(h.state, 'investigate');
});

test('hunter glides through a vault instead of teleporting', () => {
  const { h, world } = mk(hall, 2.5, 1.5);
  h.vault = { from: { x: 2.5, y: 1.5 }, to: { x: 4.5, y: 1.5 }, start: 0, until: 1 };
  updateHunter(h, world, 0.5, 0.05, rng);
  assert.ok(Math.abs(h.x - 3.5) < 1e-9 && h.vault);
  updateHunter(h, world, 1, 0.05, rng);
  assert.equal(h.x, 4.5); assert.equal(h.vault, null);
});

test('search follows fresh blood, ignores blood older than the lost sight', () => {
  const { h, world } = mk(['###########', '#.........#', '#########.#', '#########.#', '#########.#', '#########.#', '###########'], 1.5, 1.5, 99, 99);
  h.state = 'chase'; h.lastSeen = { x: 8.5, y: 1.5 }; h.lastSeenAt = 0; h.lastSeenDir = null;
  world.blood = [{ x: 9.5, y: 2.5, t: 1 }, { x: 9.5, y: 3.5, t: 2 }, { x: 9.5, y: 4.5, t: 3 }, { x: 9.5, y: 5.5, t: 6 }, { x: 1.5, y: 1.5, t: -5 }];
  let now = 0.05;
  for (let i = 0; i < 12 / 0.05 + 200; i++, now += 0.05) {
    updateHunter(h, world, now, 0.05, rng);
    if (Math.hypot(h.x - 9.5, h.y - 5.5) < 1) break;
  }
  assert.ok(Math.hypot(h.x - 9.5, h.y - 5.5) < 1, `${h.x},${h.y} ${h.state}`);
  assert.ok(h.bloodT >= 6);
});

test('hunter starts with stride 0', () => { assert.equal(createHunter({ x: 1, y: 1 }).stride, 0); });

test('a survivor behind a dropped pallet within lunge range: hunter breaks the pallet instead of lunging forever', () => {
  const { h, world } = mk(['#######', '#..D..#', '#######'], 2.6, 1.5, 4.4, 1.5);
  const { ev } = run(h, world, 0, 8);
  assert.ok(ev.filter((e) => e.type === 'miss').length <= 1, 'no endless lunges');
  assert.ok(ev.some((e) => e.type === 'palletBreak'), 'pallet broken');
});

test('inertia: chase from rest covers v*t - v*T/2 and reaches full speed', () => {
  const long = ['#'.repeat(42), '#' + '.'.repeat(40) + '#', '#'.repeat(42)];
  const { h, world } = mk(long, 1.5, 1.5, 38.5, 1.5);
  run(h, world, 0, 1);
  const v = CONFIG.HUNTER_SPEED, T = CONFIG.HUNTER_ACCEL_TIME;
  assert.ok(Math.abs(h.x - 1.5 - (v - v * T / 2 + v * 0.05 / 2)) < 0.03, `moved ${h.x - 1.5}`);
  assert.ok(Math.abs(h.vx - v) < 1e-6);
});

test('inertia: a 90 degree turn costs speed', () => {
  const { h, world } = mk(['#########', '#.......#', '#.......#', '#.......#', '#########'], 1.5, 1.5, 99, 99);
  h.state = 'investigate'; h.target = { x: 7.5, y: 1.5 };
  run(h, world, 0, 1);
  const before = Math.hypot(h.vx, h.vy);
  h.target = { x: h.x, y: 3.5 }; // sudden 90 degree turn
  run(h, world, 1, 0.05);
  assert.ok(Math.hypot(h.vx, h.vy) < before - 0.3, `before ${before} after ${Math.hypot(h.vx, h.vy)}`);
});

test('inertia: lunge ramps from the current speed, standing states keep zero velocity', () => {
  const a = mk(hall, 1.5, 1.5, 3.2, 1.5);
  a.h.state = 'chase'; a.h.lastSeen = { x: 3.2, y: 1.5 }; a.h.lastSeenAt = 0;
  updateHunter(a.h, a.world, 0, 0.05, rng);
  assert.ok(a.h.lunge && a.h.vx > 0 && a.h.vx < CONFIG.LUNGE_SPEED - 0.5);
  const b = mk(hall, 1.5, 1.5, 6.5, 1.5);
  run(b.h, b.world, 0, 1);
  b.h.blindUntil = 99; updateHunter(b.h, b.world, 1, 0.05, rng);
  assert.equal(b.h.vx, 0); assert.equal(b.h.vy, 0);
  b.h.blindUntil = -Infinity; b.h.stunUntil = 99; updateHunter(b.h, b.world, 1, 0.05, rng);
  assert.equal(b.h.vx, 0);
});

test('inertia: hunter still reaches a goal around a thin wall corner', () => {
  const { h, world } = mk(['#########', '#.......#', '#.#####.#', '#.......#', '#########'], 1.5, 1.5, 99, 99);
  h.state = 'investigate'; h.target = { x: 7.5, y: 3.5 };
  run(h, world, 0, 6);
  assert.ok(Math.hypot(h.x - 7.5, h.y - 3.5) < 0.6, `at ${h.x},${h.y}`);
});

test('search follows a visible scratch mark; an expired mark (not in the list) is ignored', () => {
  const rows = ['###########', '#.........#', '#########.#', '#########.#', '#########.#', '#########.#', '###########'];
  const go = (scratches) => {
    const { h, world } = mk(rows, 1.5, 1.5, 99, 99);
    h.state = 'chase'; h.lastSeen = { x: 8.5, y: 1.5 }; h.lastSeenAt = 0; h.lastSeenDir = null;
    world.scratches = scratches;
    let now = 0.05;
    for (let i = 0; i < 12 / 0.05 + 200; i++, now += 0.05) {
      updateHunter(h, world, now, 0.05, rng);
      if (Math.hypot(h.x - 9.5, h.y - 5.5) < 1) break;
    }
    return { h, near: Math.hypot(h.x - 9.5, h.y - 5.5) < 1 };
  };
  const a = go([[2.5, 2], [3.5, 3], [4.5, 6]].map(([y, t]) => ({ x: 9.5, y, t, until: t + 10, life: 10, lines: [] })).concat({ x: 9.5, y: 5.5, t: 7, until: 17, life: 10, lines: [] }));
  assert.ok(a.near && a.h.bloodT >= 7);
  assert.ok(!go([]).near);
});

test('recovery: walks at 25% speed, no lunge, lunges again afterwards', () => {
  const rows = ['#'.repeat(20), ...Array(3).fill('#' + '.'.repeat(18) + '#'), '#'.repeat(20)];
  const a = mk(rows, 1.5, 2.5, 9.5, 2.5); a.h.recoverUntil = 5; a.h.dir = a.h.face = { x: 1, y: 0 };
  run(a.h, a.world, 0, 0.5); const x0 = a.h.x; // inertia warm-up
  run(a.h, a.world, 0.5, 1);
  const dx = a.h.x - x0;
  assert.ok(dx > 0.9 && dx < 1.2, dx);
  const b = mk(rows, 1.5, 2.5, 3.5, 2.5); b.h.recoverUntil = 2; b.h.dir = b.h.face = { x: 1, y: 0 };
  const r = run(b.h, b.world, 0, 1.9);
  assert.equal(r.ev.length, 0); assert.equal(b.h.lunge, null);
  assert.ok(run(b.h, b.world, 1.9, 1).ev.some((e) => e.type === 'hit'));
});

test('recovery: the only way is through a window or dropped pallet: stops at it, acts right after', () => {
  for (const ch of ['W', 'D']) {
    const { h, world } = mk(['#######', '#..' + ch + '..#', '#######'], 1.5, 1.5, 5.5, 1.5);
    h.recoverUntil = 4; h.dir = h.face = { x: 1, y: 0 };
    run(h, world, 0, 3.9, 0.05);
    assert.equal(h.vault, null); assert.equal(h.breaking, null); assert.ok(h.x < 3);
    run(h, world, 3.9, 0.3, 0.05);
    assert.ok(ch === 'W' ? h.vault : h.breaking, ch);
  }
});

// a window/pallet in a wall with a gap `gap` rows below; he investigates a noise on the far side while wiping the weapon
const wipe = (ch, gap) => {
  const rows = ['#######', '#..' + ch + '..#', ...Array(gap - 1).fill('#..#..#'), '#.....#', '#######'];
  const o = mk(rows, 2.5, 1.5);
  Object.assign(o.h, { state: 'investigate', target: { x: 4.5, y: 1.5 }, stateUntil: null, recoverUntil: 4, dir: { x: 1, y: 0 } });
  return o;
};

test('recovery: a short way round beats waiting at the window or pallet: he walks it', () => {
  for (const [ch, gap] of [['W', 4], ['D', 5]]) { // longer than the vault/break path cost, shorter than wait + vault/break
    const { h, world } = wipe(ch, gap);
    let acted = false;
    run(h, world, 0, 3.9, 0.05, () => { acted ||= !!(h.vault || h.breaking); });
    assert.ok(!acted, ch); assert.ok(h.y > 2, `${ch} ${h.y}`);
  }
});

test('recovery: a long way round: he waits at the window or pallet', () => {
  for (const ch of ['W', 'D']) {
    const { h, world } = wipe(ch, 9);
    run(h, world, 0, 3.9, 0.05);
    assert.ok(h.y < 2 && h.x < 3, ch);
    run(h, world, 3.9, 0.3, 0.05);
    assert.ok(ch === 'W' ? h.vault : h.breaking, ch);
  }
});

test('hit through a window is viaWindow; in the open it is not; recovery fields set', () => {
  const w = mk(['#####', '#...#', '##W##', '#...#', '#####'], 2.5, 1.5, 2.5, 2.5);
  w.h.dir = w.h.face = { x: 0, y: 1 };
  const hw = run(w.h, w.world, 0, CONFIG.LUNGE_TIME + 0.1).ev.find((e) => e.type === 'hit');
  assert.equal(hw.viaWindow, true); assert.equal(w.h.bloody, true); assert.ok(Math.abs(w.h.recoverStart - hw.at) < 1e-9);
  const o = mk(hall, 1.5, 1.5, 3.7, 1.5);
  assert.equal(run(o.h, o.world, 0, CONFIG.LUNGE_TIME + 0.1).ev.find((e) => e.type === 'hit').viaWindow, false);
  const m = mk(hall, 1.5, 1.5, 1.5 + CONFIG.LUNGE_RANGE, 1.5);
  const v = CONFIG.SURVIVOR_SPEED * CONFIG.HASTE_MULT;
  run(m.h, m.world, 0, CONFIG.LUNGE_TIME + 0.1, 0.05, () => { m.world.survivor.x += v * 0.05; });
  assert.equal(m.h.bloody, false); assert.ok(m.h.recoverStart > 0);
});

test('lost chase: at the last-seen spot the hunter starts searching at once and follows fresh scratches', () => {
  const rows = ['##########', '#........#', '#.######.#', '#........#', '##########'];
  const scratches = [{ x: 8.5, y: 2.5, t: 1 }, { x: 6.5, y: 3.5, t: 2 }];
  const { h, world } = mk(rows, 3.5, 1.5, 99, 99, { scratches }); // survivor gone: behind the wall he would be heard (CHASE_HEAR_RADIUS)
  h.state = 'chase'; h.lastSeen = { x: 7.5, y: 1.5 }; h.lastSeenAt = 0.5;
  run(h, world, 1, 1.5); // reaches the last-seen spot well before CHASE_LOSE_TIME
  assert.equal(h.state, 'search');
  run(h, world, 2.5, 2);
  assert.ok(h.bloodT >= 2, 'follows the newest scratch');
});

test('chase: walks around a dropped pallet when the detour is shorter; beside it he breaks it (spec: human hunter p.1)', () => {
  const ring = (n) => ['#####', '#.D.#', ...Array(n).fill('#.#.#'), '#...#', '#####'];
  const short = mk(ring(1), 1.5, 3.5, 3.5, 1.5); // not beside the pallet: the short way round wins
  chaseAt(short.h, short.world.survivor);
  const a = run(short.h, short.world, 0, 8);
  assert.ok(!a.ev.some((e) => e.type === 'palletBreak'), 'no break');
  assert.ok(short.h.x > 3, `far side ${short.h.x}`);
  const beside = mk(ring(1), 1.5, 1.5, 3.5, 1.5);
  assert.ok(run(beside.h, beside.world, 0, 4).ev.some((e) => e.type === 'palletBreak'), 'beside: break');
  const long = mk(ring(6), 1.5, 1.5, 3.5, 1.5);
  assert.ok(run(long.h, long.world, 0, 8).ev.some((e) => e.type === 'palletBreak'), 'long detour: break');
});

test('lunge ramps up: speed after 0.1 s < LUNGE_SPEED, after LUNGE_RAMP_TIME about LUNGE_SPEED', () => {
  const { h, world } = mk(hall, 1.5, 1.5, 1.5 + CONFIG.LUNGE_RANGE, 1.5);
  h.pvx = h.vx = CONFIG.HUNTER_SPEED; h.state = "chase"; h.lastSeenAt = 0; h.lastSeen = { x: world.survivor.x, y: 1.5 };
  let now = 0;
  const speedAt = (t) => { for (; now < t - 1e-9; now += 0.05) { updateHunter(h, world, now, 0.05, rng); world.survivor.x += 8 * 0.05; } return Math.hypot(h.vx, h.vy); };
  assert.ok(speedAt(0.1) < CONFIG.LUNGE_SPEED - 0.05 && h.lunge);
  assert.ok(Math.abs(speedAt(CONFIG.LUNGE_RAMP_TIME) - CONFIG.LUNGE_SPEED) < 0.05);
});

test('straight runner from LUNGE_RANGE is still hit', () => {
  const { h, world } = mk(hall, 1.5, 1.5, 1.5 + CONFIG.LUNGE_RANGE, 1.5);
  h.vx = CONFIG.HUNTER_SPEED; // at chase speed, as in a real chase
  const { ev } = run(h, world, 0, 0.6, 0.05, () => { world.survivor.x += CONFIG.SURVIVOR_SPEED * 0.05; });
  assert.ok(ev.some((e) => e.type === 'hit'), JSON.stringify(ev));
});

test('window swing, medium/hard: the tip of the lunge meets him on the sill from farther than LUNGE_RANGE; from behind a corner no swing (author: better lunges into the window)', instant(() => {
  const rows = ['#########', '#.......#', '#.......#', '#..#....#', '####W####', '#.......#', '#########'];
  const go = (hx, hy) => {
    const { h, world } = mk(rows, hx, hy, 4.5, 3.6), s = world.survivor; chaseAt(h, s); h.tricks = { plain: 1 };
    Object.assign(h, { vx: 0, vy: CONFIG.HUNTER_SPEED, dir: { x: 0, y: 1 }, face: { x: (4.5 - hx), y: (3.6 - hy) } });
    s.vault = { from: { x: 4.5, y: 3.6 }, sill: { x: 4.5, y: 4.5 }, to: { x: 4.5, y: 5.5 }, start: 0, sillAt: 0.9 / CONFIG.SURVIVOR_SPEED, until: 0.9 / CONFIG.SURVIVOR_SPEED + CONFIG.VAULT_TIME_FAST, key: '4,4', kind: 'fast' };
    let lungeAt = null, dAt = null;
    for (let now = 0; now < 1.4; now += 0.05) {
      const v = s.vault;
      if (v && now >= v.until) { Object.assign(s, v.to); s.vault = null; }
      else if (v) { const [a, b, u] = now < v.sillAt ? [v.from, v.sill, (now - v.start) / (v.sillAt - v.start)] : [v.sill, v.to, (now - v.sillAt) / (v.until - v.sillAt)]; s.x = a.x + (b.x - a.x) * u; s.y = a.y + (b.y - a.y) * u; }
      const ev = updateHunter(h, world, now, 0.05, () => 0.99);
      if (h.lunge && lungeAt === null) { lungeAt = now; dAt = Math.hypot(h.x - s.x, h.y - s.y); }
      const e = ev.find((e) => e.type === 'hit' || e.type === 'miss'); if (e) return { type: e.type, lungeAt, dAt };
    }
    return { type: 'none', lungeAt, dAt };
  };
  const tip = go(4.5, 1.2);
  assert.equal(tip.type, 'hit', JSON.stringify(tip));
  assert.ok(tip.dAt > CONFIG.LUNGE_RANGE, JSON.stringify(tip));
  const corner = go(3.0, 2.7); // he sees him past the wall stub (3,3), but his body can't get through to the sill
  assert.equal(corner.lungeAt, null, JSON.stringify(corner));
}));

test('a survivor seen in a window is last seen where he lands; medium/hard drop a loop bet on a window vault (author: he vaulted, go to his side)', instant(() => {
  const rows = ['#########', '#.......#', '#.......#', '#.......#', '####W####', '#.......#', '#########'];
  const o = chasing(mk(rows, 4.5, 1.5, 4.5, 4.4)), s = o.world.survivor; o.h.face = o.h.dir = { x: 0, y: 1 };
  o.h.trick = { kind: 'plain', since: 0 };
  s.vault = { from: { x: 4.5, y: 3.6 }, sill: { x: 4.5, y: 4.5 }, to: { x: 4.5, y: 5.5 }, start: 0, sillAt: 0.1, until: 0.6, key: '4,4', kind: 'fast' };
  tick(o, 0.2);
  assert.deepEqual(o.h.lastSeen, { x: 4.5, y: 5.5 });
  assert.equal(o.h.trick, null);
}));

test('window swing: vaulting survivor just outside LUNGE_RANGE, one roll per vault', instant(() => {
  const d = CONFIG.LUNGE_RANGE + CONFIG.WINDOW_SWING_EXTRA / 2;
  const go = (r, vault) => {
    const { h, world } = mk(hall, 1.5, 1.5, 1.5 + d, 1.5); h.blindSkill = 0; // easy: a roll; medium/hard time it (next test)
    world.survivor.vault = vault;
    let n = 0; const roll = () => { n++; return r; };
    updateHunter(h, world, 0, 0.05, roll);
    return { lunged: !!h.lunge, get n() { return n; }, h, world, roll };
  };
  const win = { pallet: false };
  assert.equal(go(0.1, win).lunged, true);
  const no = go(0.9, win);
  assert.equal(no.lunged, false);
  updateHunter(no.h, no.world, 0.05, 0.05, no.roll);
  updateHunter(no.h, no.world, 0.1, 0.05, no.roll);
  assert.equal(no.n, 1); // same vault: no second roll
  no.world.survivor.vault = { pallet: false }; // new vault: new roll
  no.h.x = 1.5; no.h.y = 1.5; no.h.dir = no.h.face = { x: 1, y: 0 };
  updateHunter(no.h, no.world, 0.15, 0.05, no.roll);
  assert.equal(no.n, 2);
  assert.equal(go(0.1, { pallet: true }).lunged, false);
  assert.equal(go(0.1, null).lunged, false);
}));

test('aimPoint: leads a runner, clipped at a wall', () => {
  const { map, h } = mk(hall, 13.5, 1.5);
  const s = { ...surv(5.5, 1.5), vx: CONFIG.SURVIVOR_SPEED, vy: 0 };
  const a = aimPoint(h, s, map);
  assert.ok(a.x > 5.5 && a.x <= 5.5 + CONFIG.INTERCEPT_LEAD * CONFIG.SURVIVOR_SPEED + 1e-9, `aim ${a.x}`);
  const w = { ...surv(18.5, 1.5), vx: CONFIG.SURVIVOR_SPEED, vy: 0 };
  assert.ok(canWalk(map, w, aimPoint(h, w, map), CONFIG.ENTITY_RADIUS));
  assert.deepEqual(aimPoint(h, surv(5.5, 1.5), map), { x: 5.5, y: 1.5 }); // no vx/vy -> stands
});

test('aimPoint: vaulting survivor -> landing spot', () => {
  const { map, h } = mk(hall, 13.5, 1.5);
  const s = { ...surv(5.5, 1.5), vault: { to: { x: 7.5, y: 1.5 } } };
  assert.deepEqual(aimPoint(h, s, map), { x: 7.5, y: 1.5 });
});

test('chase: cuts ahead of a crossing runner', () => {
  const room = ['#'.repeat(22), ...Array(10).fill('#' + '.'.repeat(20) + '#'), '#'.repeat(22)];
  const go = () => {
    const { h, world } = mk(room, 5.5, 1.5, 5.5, 7.5);
    h.dir = h.face = { x: 0, y: 1 };
    const s = Object.assign(world.survivor, { vx: CONFIG.SURVIVOR_SPEED, vy: 0 });
    run(h, world, 1, 0.5, 0.05, () => { s.x += s.vx * 0.05; });
    return h.x;
  };
  const lead = CONFIG.INTERCEPT_LEAD;
  const withLead = go();
  CONFIG.INTERCEPT_LEAD = 0;
  try { assert.ok(withLead > go() + 0.05, `lead ${withLead}`); } finally { CONFIG.INTERCEPT_LEAD = lead; }
});

const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

test('pallet respect: detours instead of entering the stun zone', () => {
  const { h, world } = mk(['#######', '#.....#', '#.###.#', '#..P..#', '#######'], 1.5, 3.5, 4.5, 3.5);
  const P = { x: 3.5, y: 3.5 };
  let near = Infinity, top = Infinity, best = Infinity;
  run(h, world, 0, 3, 0.05, () => { near = Math.min(near, cheb(h, P)); top = Math.min(top, h.y); best = Math.min(best, Math.hypot(h.x - 4.5, h.y - 3.5)); });
  assert.ok(near > CONFIG.PALLET_STUN_RADIUS, `entered the stun zone: ${near}`);
  assert.ok(top < 2 && best < 2, `detour ${top} ${best}`);
});

test('pallet respect: a long way round → he waits at the stun edge, no detour', () => {
  const { h, world } = mk(['##############', '#............#', '#.##########.#', '#.....P......#', '##############'], 2.5, 3.5, 7.5, 3.5);
  const P = { x: 6.5, y: 3.5 };
  let top = Infinity, near = Infinity;
  run(h, world, 0, 2.5, 0.05, () => { top = Math.min(top, h.y); near = Math.min(near, cheb(h, P)); });
  assert.ok(top > 3 && near >= CONFIG.PALLET_STUN_RADIUS + CONFIG.ENTITY_RADIUS - 1e-9 && near < 1.5, `top ${top} near ${near}`);
});

test('pallet respect: no detour → waits, then commits', () => {
  const { h, world } = mk(['####################', '#.........P........#', '####################'], 1.5, 1.5, 11.5, 1.5);
  const P = { x: 10.5, y: 1.5 }, R = CONFIG.PALLET_STUN_RADIUS + CONFIG.ENTITY_RADIUS;
  let since = null, tIn = null, minOut = Infinity;
  const { ev } = run(h, world, 0, 8, 0.05, (now) => {
    since ??= h.respectSince;
    if (tIn === null && cheb(h, P) < R - 1e-9) tIn = now; else if (tIn === null) minOut = Math.min(minOut, cheb(h, P));
  });
  assert.ok(since !== null && tIn !== null, `${since} ${tIn}`);
  assert.ok(minOut >= R - 1e-9, `${minOut}`);
  assert.ok(Math.abs(tIn - since - CONFIG.PALLET_RESPECT_TIME) <= 0.1, `waited ${tIn - since}`);
  assert.ok(ev.some((e) => e.type === 'hit') || h.x > 11, 'passes the tile');
});

test('pallet respect: survivor far from the pallet → walks through it', () => {
  const { h, world } = mk(['####################', '#......P...........#', '####################'], 4.5, 1.5, 10.5, 1.5);
  let over = false;
  run(h, world, 0, 2, 0.05, () => { if (Math.floor(h.x) === 7) over = true; });
  assert.ok(over);
});

test('pallet respect ends at lunge range: he swings across a live pallet; pressing it he walks in instead (spec: mistakes A)', () => {
  const go = (r) => {
    const { h, world } = mk(['####################', '#.........P........#', '####################'], 9.3, 1.5, 11.0, 1.5);
    updateHunter(h, world, 0, 0.05, () => r);
    return !!h.lunge;
  };
  assert.equal(go(0.1), false); // 0.1: pressure
  assert.equal(go(0.9), true);
});

test('pressure through a standing pallet: he walks into the stun zone, no lunge until he is past it', () => {
  const { h, world } = mk(['####################', '#.........P........#', '####################'], 7.5, 1.5, 11.5, 1.5);
  const P = { x: 10.5, y: 1.5 }, roll = () => 0.1; // pressure
  let inZone = false, lungedOutside = false;
  for (let now = 0; now < 2 && !inZone; now += 0.05) {
    updateHunter(h, world, now, 0.05, roll);
    if (cheb(h, P) <= CONFIG.PALLET_STUN_RADIUS) inZone = true; else if (h.lunge) lungedOutside = true;
  }
  assert.ok(inZone && !lungedOutside, `in ${inZone} lunged ${lungedOutside}`);
});

test('impatience: each side switch at the pallet re-rolls, pressure likelier per switch', instant(() => {
  const go = (r) => {
    const { h, world } = mk(['####################', '#.........P........#', '####################'], 6.5, 1.5, 11.5, 1.5);
    chaseAt(h, world.survivor);
    updateHunter(h, world, 0, 0.05, () => 0.5); // respect
    world.survivor.x = 9.7; updateHunter(h, world, 0.05, 0.05, () => r);
    return h.palletRoll.kind;
  };
  assert.equal(go(CONFIG.PALLET_PRESSURE_CHANCE + CONFIG.PALLET_IMPATIENCE - 0.01), 'pressure');
  assert.equal(go(CONFIG.PALLET_PRESSURE_CHANCE + CONFIG.PALLET_IMPATIENCE + 0.01), 'respect');
}));

test('a side switch at the pallet: he stands HUNTER_READ_DELAY before acting on it', instant(() => {
  const { h, world } = mk(['####################', '#.........P........#', '####################'], 6.5, 1.5, 11.5, 1.5);
  chaseAt(h, world.survivor);
  let now = 0;
  for (; now < 0.3; now += 0.05) updateHunter(h, world, now, 0.05, () => 0.5);
  world.survivor.x = 9.7; const t0 = now, x0 = h.x;
  for (; now < t0 + CONFIG.HUNTER_READ_DELAY - 0.05; now += 0.05) updateHunter(h, world, now, 0.05, () => 0.9);
  assert.equal(h.x, x0, 'stood while reading');
  for (; now < t0 + CONFIG.HUNTER_READ_DELAY + CONFIG.HUNTER_READ_SPREAD + 0.3; now += 0.05) updateHunter(h, world, now, 0.05, () => 0.9);
  assert.ok(h.x > x0 + 0.1, `moves after: ${h.x}`);
}));

test('pressureBonus (easy) makes pressure likelier at a standing pallet', () => {
  const go = (bonus) => {
    const { h, world } = mk(['####################', '#.........P........#', '####################'], 6.5, 1.5, 11.5, 1.5);
    chaseAt(h, world.survivor); h.pressureBonus = bonus;
    updateHunter(h, world, 0, 0.05, () => CONFIG.PALLET_PRESSURE_CHANCE + 0.1);
    return h.palletRoll.kind;
  };
  assert.equal(go(0), 'respect');
  assert.equal(go(0.15), 'pressure');
});

test('hit over a dropped pallet: in lunge range he swings across it instead of walking around', () => {
  const { h, world } = mk(['#########', '#.......#', '#...D...#', '#.......#', '#########'], 4.5, 1.5, 4.5, 3.1);
  h.dir = h.face = { x: 0, y: 1 };
  const { ev } = run(h, world, 0, 0.6);
  assert.ok(ev.some((e) => e.type === 'hit'), JSON.stringify(ev));
});

const chasing = (o) => { o.h.state = 'chase'; o.h.lastSeen = { x: o.world.survivor.x, y: o.world.survivor.y }; o.h.lastSeenAt = 0; return o; };
const tick = (o, now, r = rng, dt = 0.05) => updateHunter(o.h, o.world, now, dt, r);
const R0 = CONFIG.ENTITY_RADIUS;

test('face follows dir by default; canSee uses face', () => {
  const { map, h, world } = mk(hall, 1.5, 1.5, 6.5, 1.5);
  assert.deepEqual(h.face, h.dir);
  h.face = { x: -1, y: 0 };
  assert.equal(canSee(h, surv(6.5, 1.5), map), false); // dir still +x, face decides
  world.survivor.x = 99; tick({ h, world }, 0);
  assert.deepEqual(h.face, { x: -1, y: 0 }, 'a 180 deg turn waits for his reaction');
  for (let now = 0.05; now < CONFIG.HUNTER_REACTION + 2 * CONFIG.FLICK_TIME + 0.05; now += 0.05) tick({ h, world }, now);
  assert.ok(h.face.x * h.dir.x + h.face.y * h.dir.y > 0.97, `flicked round: ${JSON.stringify(h.face)}`);
});

test('hearing: in chase, a survivor behind a wall within CHASE_HEAR_RADIUS stays known; outside it the old CHASE_LOSE_TIME rule applies', () => {
  const rows = ['#'.repeat(21), '#' + '.'.repeat(19) + '#', '#.' + '#'.repeat(17) + '.#', '#' + '.'.repeat(19) + '#', '#'.repeat(21)];
  const near = chasing(mk(rows, 5.5, 3.5, 5.5, 1.5));
  const { now } = run(near.h, near.world, 0, 1);
  assert.equal(near.h.state, 'chase');
  assert.ok(near.h.lastSeenAt >= now - 0.1, `heard at ${near.h.lastSeenAt}`);
  const far = chasing(mk(rows, 15.5, 3.5, 5.5, 1.5));
  far.h.lastSeen = { x: 15.5, y: 3.5 }; // lost right here: he searches at once
  tick(far, 0.05);
  assert.equal(far.h.lastSeenAt, 0);
  assert.equal(far.h.state, 'search');
});

test('hearing in chase: behind a wall 2 tiles off, a still or walking survivor is not heard, a running one is (author: ears were a wallhack)', () => {
  const rows = ['#'.repeat(21), '#' + '.'.repeat(19) + '#', '#.' + '#'.repeat(17) + '.#', '#' + '.'.repeat(19) + '#', '#'.repeat(21)];
  for (const [mode, want] of [['still', false], ['walk', false], ['run', true]]) {
    const o = chasing(mk(rows, 5.5, 3.5, 5.5, 1.5)), s = o.world.survivor; s.running = mode === 'run';
    let now = 0; for (let i = 0; i < 10; i++, now += 0.05) { if (mode !== 'still') s.x += CONFIG.SURVIVOR_WALK_SPEED * 0.05; o.h.x = s.x; o.h.y = 3.5; o.h.dir = o.h.face = { x: 0, y: 1 }; tick(o, now); }
    assert.equal(o.h.lastSeenAt > 0, want, mode);
  }
});

test('blind medium/hard can guess the wrong way: past BLIND_TOWARD_CHANCE the heading is random', () => {
  const { h, world } = mk(blindRoom, 2.5, 3.5, 11.5, 3.5); h.blindSkill = 1;
  blindHunter(h, world.map, world.survivor, 0, 2.5, () => 0.99);
  assert.ok(h.blindGoal.x < 11.5 - 3, `goal ${JSON.stringify(h.blindGoal)}`);
});

const tWall = ['#######', '#.....#', '#.....#', '#..#..#', '#..#..#', '#######'];

test('hide: light turned away until the ambush', () => {
  const o = chasing(mk(tWall, 1.5, 4.5, 4.5, 3.5)), s = o.world.survivor; o.h.tricks = { hide: 1 };
  let lungeAt = null, openAt = null, now = 0;
  for (; now < 4 && lungeAt === null; now += 0.05) {
    const ev = tick(o, now);
    if (o.h.lunge || ev.some((e) => e.type === 'swing' || e.type === 'hit')) { lungeAt = now; break; }
    if (canWalk(o.map, o.h, s, R0) && Math.hypot(s.x - o.h.x, s.y - o.h.y) <= CONFIG.LUNGE_RANGE) openAt ??= now;
    else if (now >= CONFIG.HUNTER_REACTION + 2 * CONFIG.FLICK_TIME && !canWalk(o.map, o.h, s, R0) && !hasLineOfSight(o.map, s, o.h)) { // he hides it only while the survivor cannot see him (once his flick away is done)
      assert.equal(o.h.trick?.kind, 'hide');
      assert.ok((s.x - o.h.x) * o.h.face.x + (s.y - o.h.y) * o.h.face.y < 0, `light on him at ${now}`);
    }
  }
  assert.ok(lungeAt !== null, 'no lunge');
  assert.ok(openAt === null || lungeAt - openAt <= 1.5 * CONFIG.FLICK_TIME + 0.1 + 1e-9, `${openAt} ${lungeAt}`); // the ambush flick: quick, not instant
});

// a square loop: window on the top run, the short side is the left one
const loop = ['##########', '#.....W..#', '#.######.#', '#........#', '##########'];

test('a double-back on a loop (a bet against the run, a fake) holds off the next for DOUBLE_BACK_COOLDOWN: he follows the run (author: no commitment)', () => {
  const o = mk(loop, 2.5, 3.5, 5.5, 1.5), g = o.world.survivor;
  const roll = (now, seq) => { o.h.trick = null; let i = 0; const r = () => seq[i++ % seq.length]; o.h.state = 'chase'; o.h.lastSeen = { x: g.x, y: g.y }; o.h.lastSeenAt = now; o.h.tricks = { plain: 0.5, fake: 0.5 };
    updateHunter(o.h, o.world, now, 0.05, r); return o.h.trick; };
  g.vx = 0; g.vy = 0.6;
  const first = roll(0, [0.1, 0.99]); // plain, against the run
  assert.ok(first && first.kind === 'plain' && first.follow === false, JSON.stringify(first));
  const next = roll(1, [0.9, 0.99]); // would be a fake against the run: on cooldown
  assert.ok(next && next.kind === 'plain' && next.follow === true, JSON.stringify(next));
  const later = roll(1 + CONFIG.DOUBLE_BACK_COOLDOWN, [0.9, 0.99]);
  assert.equal(later?.kind, 'fake');
});

test('fake: starts on the long side, turns on the vault', instant(() => {
  const o = chasing(mk(loop, 2.5, 3.5, 5.5, 1.5)), s = o.world.survivor, fake = () => 0.9; o.h.tricks = { plain: 0.4, hide: 0.3, fake: 0.3 }; s.vx = 0; s.vy = 0.6; // the fake is out of the default mix (author), kept in code; moving, not waiting at the window (a still one gets the window 50/50 hold)
  const short = findPath(o.map, o.h, s), cut = new Set(short.slice(0, Math.ceil(short.length / 2)).map((p) => `${p.x},${p.y}`));
  const alt = findPath(o.map, o.h, s, (x, y) => cut.has(`${x + 0.5},${y + 0.5}`));
  const d = (p) => Math.hypot(o.h.x - p.x, o.h.y - p.y), a0 = d(alt[2]), s0 = d(short[2]);
  let now = 0;
  for (; now < 0.5; now += 0.05) tick(o, now, fake);
  assert.equal(o.h.trick.kind, 'fake');
  assert.ok(d(alt[2]) < a0 && d(short[2]) > s0, `alt ${a0}->${d(alt[2])} short ${s0}->${d(short[2])}`);
  s.vault = { from: { x: 5.5, y: 1.5 }, to: { x: 7.5, y: 1.5 }, start: now, until: now + 0.5 };
  for (const t = now + 0.2; now < t; now += 0.05) tick(o, now, fake);
  assert.notEqual(o.h.trick?.kind, 'fake'); // the vault ends the fake (medium/hard drop the trick altogether: round to his side)
  assert.ok((s.vault.to.x - o.h.x) * o.h.vx + (s.vault.to.y - o.h.y) * o.h.vy > 0, `v ${o.h.vx},${o.h.vy}`);
}));

test('trick ends when the survivor runs into the open, and on stun', instant(() => {
  const o = chasing(mk(tWall, 1.5, 4.5, 4.5, 3.5)); o.h.tricks = { hide: 1 };
  tick(o, 0); assert.equal(o.h.trick.kind, 'hide');
  Object.assign(o.world.survivor, { x: 1.5, y: 1.5 }); // open floor, straight line
  tick(o, 0.05); assert.equal(o.h.trick, null); assert.notDeepEqual(o.h.face, o.h.dir, 'the light comes back with a flick, not at once');
  for (let now = 0.1; now < 0.1 + CONFIG.HUNTER_REACTION + 2 * CONFIG.FLICK_TIME; now += 0.05) tick(o, now);
  assert.ok(o.h.face.x * o.h.dir.x + o.h.face.y * o.h.dir.y > 0.97, JSON.stringify(o.h.face));
  const b = chasing(mk(tWall, 1.5, 4.5, 4.5, 3.5)); b.h.tricks = { hide: 1 };
  tick(b, 0); assert.equal(b.h.trick.kind, 'hide');
  b.h.stunUntil = 1; tick(b, 0.05); assert.equal(b.h.trick, null);
}));

test('cornering: approaches from the window side', () => {
  const room = (win) => ['#'.repeat(22), ...Array.from({ length: 10 }, (_, i) => '#' + '.'.repeat(20).split('').map((c, x) => (win && i === 6 && x === 14 ? 'W' : c)).join('') + '#'), '#'.repeat(22)];
  const go = (win, vx = CONFIG.SURVIVOR_SPEED) => {
    const { h, world } = mk(room(win), 10.5, 1.5, 10.5, 7.5);
    world.survivor.vx = vx; world.survivor.vy = 0;
    h.dir = h.face = { x: 0, y: 1 }; h.state = 'chase';
    run(h, world, 1, 0.5);
    return h.x;
  };
  assert.ok(go(true) > go(false) + 0.05, 'runs at the window east: x grows');
  assert.ok(Math.abs(go(true, 0) - 10.5) <= 0.05, 'standing: no cut-off');
  assert.ok(Math.abs(go(true, -CONFIG.SURVIVOR_SPEED) - go(false, -CONFIG.SURVIVOR_SPEED)) <= 0.05, 'runs away from it: no cut-off');
});

test('cornering: off within lunge range', () => {
  const rows = ['#'.repeat(22), ...Array.from({ length: 10 }, (_, i) => '#' + '.'.repeat(20).split('').map((c, x) => (i === 3 && x === 14 ? 'W' : c)).join('') + '#'), '#'.repeat(22)];
  const { h, world } = mk(rows, 10.5, 3.5, 10.5, 3.5 + CONFIG.LUNGE_RANGE - 0.3);
  h.dir = h.face = { x: 0, y: 1 }; h.state = 'chase';
  run(h, world, 1, 0.3);
  assert.ok(h.lunge || Math.abs(h.x - 10.5) <= 0.05, `x ${h.x}`);
});

test('cornering: a standing survivor with a window on the hunter\'s side still gets swung at', () => {
  const rows = ['#'.repeat(22), ...Array.from({ length: 10 }, (_, i) => '#' + '.'.repeat(20).split('').map((c, x) => (i === 4 && x === 15 ? 'W' : c)).join('') + '#'), '#'.repeat(22)];
  const { h, world } = mk(rows, 14.5, 5.5, 10.5, 5.5);
  h.dir = h.face = { x: -1, y: 0 }; h.state = 'chase';
  let lunged = false;
  run(h, world, 1, 3, 0.05, () => { lunged ||= !!h.lunge; });
  assert.ok(lunged, `stuck at ${h.x.toFixed(2)},${h.y.toFixed(2)}`);
});

test('a runner is still hit when the hunter comes in 20° off his line, at 60 fps', () => {
  const room = ['#'.repeat(22), ...Array(10).fill('#' + '.'.repeat(20) + '#'), '#'.repeat(22)];
  const { h, world } = mk(room, 3.5, 5.5, 3.5 + CONFIG.LUNGE_RANGE, 5.5);
  const a = 20 * Math.PI / 180;
  h.state = 'chase'; h.vx = h.pvx = CONFIG.HUNTER_SPEED * Math.cos(a); h.vy = h.pvy = CONFIG.HUNTER_SPEED * Math.sin(a);
  const { ev } = run(h, world, 0, CONFIG.LUNGE_TIME + 0.1, 1 / 60, () => { world.survivor.x += CONFIG.SURVIVOR_SPEED / 60; });
  assert.ok(ev.some((e) => e.type === 'hit'), JSON.stringify(ev));
});

test('hunter vault: facing is locked along the vault, even with a hide trick', () => {
  const { h, world } = mk(['#####', '#...#', '##W##', '#...#', '#####'], 2.5, 1.5, 99, 99, { noises: [{ x: 2.5, y: 3.5, t: 0.01, radius: Infinity }] });
  world.map.tiles[1][1] = '#'; world.map.tiles[1][3] = '#'; world.map.tiles[3][1] = '#'; world.map.tiles[3][3] = '#';
  h.dir = h.face = { x: 1, y: 0 };
  const faces = [];
  run(h, world, 0, 4, 0.05, () => { if (h.vault) faces.push({ ...h.face }); });
  assert.ok(faces.length > 0 && faces.every((f) => Math.abs(f.x) < 1e-9 && Math.abs(f.y - 1) < 1e-9), JSON.stringify(faces[0]));
  const o = mk(['#####', '#...#', '##W##', '#...#', '#####'], 2.5, 1.5, 3.5, 1.5);
  Object.assign(o.h, { state: 'chase', trick: { kind: 'hide', since: 0 }, vault: { from: { x: 2.5, y: 1.5 }, to: { x: 2.5, y: 3.5 }, start: 0, until: 1 } });
  tick(o, 0.1);
  assert.ok(Math.abs(o.h.face.y - 1) < 1e-9, JSON.stringify(o.h.face));
});

test('hide: the light turns away only while the survivor cannot see him', () => {
  const room = ['#########', '#...W...#', '#...#...#', '#.......#', '#########'];
  const o = mk(room, 2.5, 1.5, 6.5, 1.5); // a window between them: no straight walk (a loop), but he is in plain view
  Object.assign(o.h, { state: 'chase', trick: { kind: 'hide', since: 0 }, dir: { x: 1, y: 0 } });
  tick(o, 0.1);
  assert.ok(o.h.face.x > 0, `in plain view he keeps his light on: ${JSON.stringify(o.h.face)}`);
});

test('reacts HUNTER_REACTION late: a survivor stepping into view is chased only after it', () => {
  const { h, world } = mk(hall, 2.5, 1.5);
  h.face = { x: 1, y: 0 };
  let now = 0;
  for (; now < 0.5; now += 0.05) updateHunter(h, world, now, 0.05, rng);
  const t0 = now; Object.assign(world.survivor, { x: 7.5, y: 1.5 });
  const stateAt = (t) => { for (; now < t - 1e-9; now += 0.05) updateHunter(h, world, now, 0.05, rng); return h.state; };
  assert.notEqual(stateAt(t0 + CONFIG.HUNTER_REACTION - 0.05), 'chase');
  assert.equal(stateAt(t0 + CONFIG.HUNTER_REACTION + 0.1), 'chase');
});

test('a survivor flashing into reach: he swings HUNTER_REACTION later, and misses the real one', () => {
  const { h, world } = mk(hall, 2.5, 1.5, 17.5, 1.5);
  chaseAt(h, world.survivor); h.face = { x: 1, y: 0 };
  const s = world.survivor, ev = [];
  let now = 0;
  for (; now < 0.3; now += 0.05) updateHunter(h, world, now, 0.05, rng);
  const blip = now; s.x = h.x + 1.2; // one tick in reach
  ev.push(...updateHunter(h, world, now, 0.05, rng).map((e) => ({ ...e, at: now }))); now += 0.05;
  s.x = 17.5;
  for (let i = 0; i < 20; i++, now += 0.05) ev.push(...updateHunter(h, world, now, 0.05, rng).map((e) => ({ ...e, at: now })));
  const sw = ev.filter((e) => e.type === 'hit' || e.type === 'miss');
  assert.ok(sw.length && sw[0].type === 'miss' && sw.every((e) => e.at >= blip + CONFIG.HUNTER_REACTION - 1e-6), JSON.stringify(ev));
  assert.ok(h.recoverUntil > blip + CONFIG.HUNTER_REACTION, 'he did lunge');
});

test('bait: comes to the stun edge, backs off, comes back, never inside; then pressures', () => {
  const { h, world } = mk(['####################', '#.........P........#', '####################'], 1.5, 1.5, 11.5, 1.5);
  const P = { x: 10.5, y: 1.5 }, R = CONFIG.PALLET_STUN_RADIUS + CONFIG.ENTITY_RADIUS;
  const q = [0.9]; const roll = () => q.shift() ?? 0.5; // 0.9: bait (above pressure and respect)
  let since = null, tIn = null, edges = 0, wasNear = false, farAfterEdge = false;
  for (let now = 0; now < 8; now += 0.05) {
    updateHunter(h, world, now, 0.05, roll);
    since ??= h.respectSince;
    const c = cheb(h, P);
    if (tIn === null && c < R - 1e-9) tIn = now;
    if (tIn !== null) continue;
    if (c < R + 0.2 && !wasNear) { edges++; wasNear = true; }
    if (c > R + 1 && wasNear) { wasNear = false; farAfterEdge = true; }
  }
  assert.equal(h.palletRoll?.kind ?? 'bait', 'bait');
  assert.ok(edges >= 2 && farAfterEdge, `edges ${edges} back ${farAfterEdge}`);
  assert.ok(tIn !== null && tIn - since >= CONFIG.PALLET_RESPECT_TIME - 0.1, `in at ${tIn}, since ${since}`);
});

test('loop guess: he bets on the side the survivor runs to, or double-thinks the other way', () => {
  const block = ['#########', '#.......#', '#.#####.#', '#.......#', '#########'];
  const go = (q) => {
    const { h, world } = mk(block, 4.5, 3.5, 4.5, 1.5);
    Object.assign(world.survivor, { vx: CONFIG.SURVIVOR_SPEED, vy: 0 }); // seen running east, round the block
    chaseAt(h, world.survivor); h.face = { x: 0, y: -1 }; h.dir = h.face = { x: 0, y: -1 };
    const roll = () => q.shift() ?? 0.5;
    for (let now = 0; now < 0.6; now += 0.05) updateHunter(h, world, now, 0.05, roll);
    return h.x;
  };
  assert.ok(go([0.1, 0.1]) > 5, 'follow: east'); // 0.1: plain trick; 0.1 < GUESS_FOLLOW_CHANCE
  assert.ok(go([0.1, 0.9]) < 4, 'double-think: west');
});

test('lost sight: runs on to where the survivor should be, not to the last seen point; never through a wall', () => {
  const go = (rows, sx) => {
    const { h, world } = mk(rows, 1.5, 1.5, sx, 1.5);
    const s = world.survivor; s.vx = CONFIG.SURVIVOR_SPEED;
    let now = 0;
    for (; now < 0.5; now += 0.05) { s.x += s.vx * 0.05; updateHunter(h, world, now, 0.05, rng); } // seen running east
    const L = { ...h.lastSeen }; s.x = 99; s.y = 99; // gone
    for (const t = now + 0.6; now < t; now += 0.05) updateHunter(h, world, now, 0.05, rng);
    return { L, end: h.path?.at(-1) ?? h };
  };
  const open = go(['#'.repeat(30), '#' + '.'.repeat(28) + '#', '#'.repeat(30)], 4.5);
  assert.ok(open.end.x > open.L.x + 1, `goal ${open.end.x} last seen ${open.L.x}`);
  const wall = go(['#'.repeat(12), '#' + '.'.repeat(10) + '#', '#'.repeat(12)], 7.5); // runs into the east wall
  assert.ok(wall.end.x <= 10.5, `goal ${wall.end.x}`);
});

test('beside a dropped pallet with a window right next to it: breaks the pallet, does not vault', () => {
  const { h, world } = mk(['#########', '#.......#', '#.......#', '##DW#####', '#.......#', '#.......#', '#.......#', '#########'], 2.5, 2.5, 2.5, 6.4);
  chaseAt(h, world.survivor);
  const { ev } = run(h, world, 0, 3.5);
  assert.ok(!ev.some((e) => e.type === 'hunterVault') && ev.some((e) => e.type === 'palletBreak'), JSON.stringify(ev));
});

test('just after a hit (wiping the weapon) he does not break a pallet beside him: only once recovered', () => {
  const { h, world } = mk(['#########', '#.......#', '#.......#', '##D######', '#.......#', '#.......#', '#.......#', '#########'], 2.5, 2.5, 2.5, 5.4);
  chaseAt(h, world.survivor); h.recoverUntil = 1.5;
  const { ev } = run(h, world, 0, 1.5 + CONFIG.PALLET_BREAK_TIME + 0.5);
  const b = ev.find((e) => e.type === 'palletBreak');
  assert.ok(b && b.at >= 1.5 + CONFIG.PALLET_BREAK_TIME - 0.06, JSON.stringify(ev));
});

test('two hops on a pallet do not pull him off a survivor he can walk straight to', () => {
  const { h, world } = mk(['#########', '#.......#', '#.......#', '##D#.####', '#.......#', '#.......#', '#########'], 4.5, 1.5, 4.5, 5.5);
  chaseAt(h, world.survivor); h.hops = { '2,3': 2 };
  const { ev } = run(h, world, 0, 2);
  assert.ok(!ev.some((e) => e.type === 'palletBreak') && ev.some((e) => e.type === 'hit'), JSON.stringify(ev));
});

test('speedMult scales his walking speed and tricks weights are per hunter', () => {
  const dist = (mult) => {
    const { h, world } = mk(hall, 2.5, 1.5, 17.5, 1.5);
    h.speedMult = mult; chaseAt(h, world.survivor); h.face = { x: 1, y: 0 };
    run(h, world, 0, 3);
    return h.x - 2.5;
  };
  const r = dist(0.85) / dist(1);
  assert.ok(r > 0.8 && r < 0.9, r);
});

test('chase: a survivor dancing on the CHASE_HEAR_RADIUS edge behind a wall does not freeze him (keeps the goal for HUNTER_REACTION)', () => {
  const rows = ['#'.repeat(31), '#' + '.'.repeat(29) + '#', '#.' + '#'.repeat(27) + '.#', '#' + '.'.repeat(29) + '#', '#'.repeat(31)];
  const o = chasing(mk(rows, 15.5, 3.5, 15.5 + Math.sqrt(21), 1.5)), s = o.world.survivor, dx0 = Math.sqrt(21);
  const xs = [];
  for (let i = 0, now = 0; i < 160; i++, now += 0.05) {
    const off = dx0 + (Math.floor(i / 2) % 2 ? 0.4 : -0.4); // in and out of hearing every 0.1 s
    s.vx = (o.h.x + off - s.x) / 0.05; s.vy = 0; s.x = Math.min(28.5, Math.max(1.5, o.h.x + off));
    tick(o, now); xs.push({ x: o.h.x, y: o.h.y });
    if (o.h.y < 2.5) break; // round the wall's end: the dance is over (the teleporting survivor gets caught)
  }
  for (let i = 0; i + 32 <= xs.length; i++) {
    const net = Math.hypot(xs[i + 31].x - xs[i].x, xs[i + 31].y - xs[i].y); // net: dithering on the spot is standing still
    assert.ok(net > 0.3, `stood still from tick ${i}: ${net.toFixed(2)}`);
  }
});

test('no loop trick on a survivor seen beyond CHASE_HEAR_RADIUS across a window', instant(() => {
  const o = chasing(mk(['############', '#....W.....#', '############'], 1.5, 1.5, 8.5, 1.5));
  o.h.face = { x: 1, y: 0 };
  tick(o, 0);
  assert.ok(canSee(o.h, o.world.survivor, o.map));
  assert.equal(o.h.trick, null);
}));

test('chase without sight: a heard noise (a fast vault, radius Infinity) moves his last seen point there', instant(() => {
  const o = mk(hall, 10.5, 1.5, 99, 99);
  Object.assign(o.h, { state: 'chase', lastSeen: { x: 13.5, y: 1.5 }, lastSeenAt: 0, face: { x: 1, y: 0 } });
  o.world.noises.push({ x: 1.5, y: 1.5, t: 0.01, radius: Infinity, error: 0 });
  run(o.h, o.world, 0.05, 1);
  assert.deepEqual(o.h.lastSeen, { x: 1.5, y: 1.5 });
  assert.ok(o.h.x < 8, o.h.x);
}));

test('a survivor who has landed beyond a window is out of reach; mid-vault he is not', () => {
  const rows = ['#####', '#...#', '##W##', '#...#', '#####'];
  const landed = mk(rows, 2.5, 1.9, 2.5, 3.5); // pressed to the sill vs the landing spot: 1.6 apart
  landed.h.dir = landed.h.face = { x: 0, y: 1 }; landed.h.lunge = { until: CONFIG.LUNGE_TIME, accel: Infinity };
  const a = run(landed.h, landed.world, 0, 0.1).ev;
  assert.ok(!a.some((e) => e.type === 'hit'), 'landed: no hit over the window');
  const mid = mk(rows, 2.5, 1.9, 2.5, 3.5);
  mid.world.survivor.vault = { kind: 'fast' }; mid.h.dir = mid.h.face = { x: 0, y: 1 }; mid.h.lunge = { until: CONFIG.LUNGE_TIME, accel: Infinity };
  assert.ok(run(mid.h, mid.world, 0, 0.1).ev.some((e) => e.type === 'hit'), 'mid-vault: hit');
});

const room = ['##############', '#............#', '#............#', '#............#', '#............#', '#............#', '##############'];
const giveUpAt = (extra) => { // chase starts at t=0 on a survivor 5 tiles off, two gens: id 2 further along
  const o = mk(room, 2.5, 3.5, 7.5, 3.5, { gens: [{ id: 1, x: 12.5, y: 1.5, stage: 0, fixed: false }, { id: 2, x: 1.5, y: 5.5, stage: 1, fixed: false }], ...extra });
  o.h.face = { x: 1, y: 0 };
  updateHunter(o.h, o.world, 0, 0.05, rng);
  assert.equal(o.h.state, 'chase');
  return o;
};

test('a chase of CHASE_GIVE_UP s without a hit: he drops it and heads for the most advanced gen', () => {
  const o = giveUpAt();
  updateHunter(o.h, o.world, CONFIG.CHASE_GIVE_UP - 0.1, 0.05, rng);
  assert.equal(o.h.state, 'chase');
  updateHunter(o.h, o.world, CONFIG.CHASE_GIVE_UP, 0.05, rng);
  assert.equal(o.h.state, 'patrol');
  assert.equal(o.h.target.genId, 2);
});

test('easy: he gives up after EASY_CHASE_GIVE_UP s', () => {
  assert.equal(createGame({ map: parseMap(MAP_ROWS), tasks: [{ id: 1, level: 1, buggy: '' }], difficulty: 'easy' }).hunter.giveUpTime, CONFIG.EASY_CHASE_GIVE_UP);
  const o = giveUpAt(); o.h.giveUpTime = CONFIG.EASY_CHASE_GIVE_UP;
  updateHunter(o.h, o.world, CONFIG.EASY_CHASE_GIVE_UP, 0.05, rng);
  assert.equal(o.h.state, 'patrol');
});

test('after giving up he ignores a seen survivor beyond CHASE_GIVE_UP_NEAR for CHASE_GIVE_UP_IGNORE s, not one close by', () => {
  const o = giveUpAt(), t = CONFIG.CHASE_GIVE_UP;
  updateHunter(o.h, o.world, t, 0.05, rng);
  Object.assign(o.world.survivor, { x: o.h.x + 4, y: o.h.y }); o.h.dir = o.h.face = { x: 1, y: 0 }; o.h.seen = [];
  updateHunter(o.h, o.world, t + 1, 0.05, rng);
  assert.equal(o.h.state, 'patrol');
  Object.assign(o.world.survivor, { x: o.h.x + 1.5, y: o.h.y }); o.h.dir = o.h.face = { x: 1, y: 0 }; o.h.seen = [];
  updateHunter(o.h, o.world, t + 2, 0.05, rng);
  assert.equal(o.h.state, 'chase');
});

test('a hit restarts the give-up clock', () => {
  const o = giveUpAt();
  o.h.chaseSince = 0; o.world.survivor.x = o.h.x + 0.5; o.h.lunge = { until: 50.3, accel: Infinity };
  assert.ok(updateHunter(o.h, o.world, 50, 0.05, rng).some((e) => e.type === 'hit'));
  o.world.survivor.x = o.h.x + 5; o.h.seen = []; o.h.recoverUntil = 0;
  updateHunter(o.h, o.world, CONFIG.CHASE_GIVE_UP, 0.05, rng);
  assert.equal(o.h.state, 'chase');
});

test('vault guess (hard): a survivor running at a window -> he heads for the landing; turning away -> he drops it after HUNTER_READ_DELAY; never with guessChance 0', () => {
  const rows = ['#'.repeat(22), ...Array.from({ length: 10 }, (_, i) => '#' + '.'.repeat(20).split('').map((c, x) => (i === 6 && x === 14 ? 'W' : c)).join('') + '#'), '#'.repeat(22)];
  const go = (r, extra = {}) => {
    const { h, world } = mk(rows, 12.5, 1.5, 12.5, 7.5);
    Object.assign(h, { state: 'chase', dir: { x: 0, y: 1 }, face: { x: 0, y: 1 } }, extra);
    const s = Object.assign(world.survivor, { vx: CONFIG.SURVIVOR_SPEED, vy: 0 });
    let now = 1;
    const tick = (n) => { for (let i = 0; i < n; i++, now += 0.05) { updateHunter(h, world, now, 0.05, r); s.x += s.vx * 0.05; } };
    tick(4);
    return { h, s, tick };
  };
  const yes = go(() => 0.1);
  assert.deepEqual(yes.h.guess?.to, { x: 16.5, y: 7.5 });
  const no = go(() => 0.5);
  assert.equal(no.h.guess ?? null, null); assert.ok(yes.h.x > no.h.x + 0.02, `${yes.h.x} vs ${no.h.x}`);
  assert.equal(go(() => 0.1, { guessChance: 0 }).h.guess ?? null, null);
  yes.s.vx = -CONFIG.SURVIVOR_SPEED; yes.s.vy = 0; // turns away west, off the window and not at him (running at him now gets a long lunge)
  yes.tick(Math.round((CONFIG.HUNTER_READ_DELAY - 0.1) / 0.05));
  assert.ok(yes.h.guess, 'still on the guess while reading');
  yes.tick(Math.round((CONFIG.HUNTER_REACTION + 0.2) / 0.05));
  assert.equal(yes.h.guess, null);
});

const blindRoom = ['#############', '#...........#', '#...........#', '#...........#', '#...........#', '#...........#', '#############'];
test('blind easy: rng < BLIND_TOWARD_CHANCE gropes toward the survivor at half speed and never hits, even point-blank', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 7.2, 3.5); h.blindSkill = 0;
  h.state = 'chase'; h.lastSeen = { x: 7.2, y: 3.5 };
  blindHunter(h, world.map, world.survivor, 0, 2.5, () => 0.2);
  const { ev } = run(h, world, 0, 1);
  assert.ok(h.x > 6.6, `moved to ${h.x}`); assert.equal(h.lunge, null);
  assert.ok(!ev.some((e) => e.type === 'hit' || e.type === 'miss'), 'no blow');
  const b = mk(blindRoom, 2.5, 3.5, 11.5, 3.5); b.h.blindSkill = 0;
  blindHunter(b.h, b.world.map, b.world.survivor, 0, 2.5, () => 0.2);
  run(b.h, b.world, 0, 2);
  assert.ok(b.h.x - 2.5 < CONFIG.HUNTER_SPEED * CONFIG.BLIND_SPEED_MULT[0] * 2 + 0.01 && b.h.x - 2.5 > 1, `walked ${b.h.x - 2.5}`);
});

test('blind easy: rng >= BLIND_TOWARD_CHANCE gropes a random way, not at the survivor', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 11.5, 3.5); h.blindSkill = 0;
  blindHunter(h, world.map, world.survivor, 0, 2.5, () => 0.75); // heading pi: away from him
  run(h, world, 0, 1);
  assert.ok(h.x < 6.2, `at ${h.x}`);
});

test('blind: a heard moan turns him and is where he searches afterwards; heard once only', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 11.5, 3.5);
  blindHunter(h, world.map, world.survivor, 0, 2.5, () => 0.2);
  run(h, world, 0, 0.5);
  world.noises.push({ x: 6.5, y: 5.5, t: 0.5, radius: 8 });
  const y0 = h.y; run(h, world, 0.5, 1);
  assert.ok(h.y > y0 + 0.2, `turned to the moan, y ${h.y}`);
  assert.deepEqual(h.lastSeen, { x: 6.5, y: 5.5 }); assert.equal(h.noiseT, 0.5);
  run(h, world, 1.5, 1.5);
  assert.equal(h.state, 'search'); assert.deepEqual(h.search.points[0], { x: 6.5, y: 5.5 });
});

test('pallet stun still stands still', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 11.5, 3.5);
  blindHunter(h, world.map, world.survivor, 0, -1, () => 0.2); h.stunUntil = 2;
  run(h, world, 0, 1);
  assert.deepEqual({ x: h.x, y: h.y }, { x: 6.5, y: 3.5 });
});

const moving = (w) => { w.survivor.vx = 1; w.survivor.vy = 0; return w; };
test('blind does not interrupt a pallet break: he finishes it (the flashlight only blinds)', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 11.5, 3.5);
  h.breaking = { x: 7.5, y: 3.5, until: 0.5 };
  blindHunter(h, world.map, world.survivor, 0, 2.5, () => 0.2);
  const { ev } = run(h, world, 0, 1);
  assert.ok(ev.some((e) => e.type === 'palletBreak'), 'pallet broken while blind'); assert.equal(h.breaking, null);
});

test('blind does not cancel a lunge already under way', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 11.5, 3.5);
  h.lunge = { until: 0.7, accel: Infinity };
  blindHunter(h, world.map, world.survivor, 0, 2.5, () => 0.2);
  assert.ok(h.lunge);
});

test('blind medium: toward the survivor (when the roll says so) at full speed, hears steps within 2 tiles, never swings', () => {
  const { h, world } = mk(blindRoom, 2.5, 3.5, 11.5, 3.5); h.blindSkill = 1;
  blindHunter(h, world.map, world.survivor, 0, 2.5, () => 0.2); // under BLIND_TOWARD_CHANCE[1]
  run(h, world, 0, 2);
  assert.ok(h.x - 2.5 > CONFIG.HUNTER_SPEED * 0.9 * 2 && h.x - 2.5 < CONFIG.HUNTER_SPEED * CONFIG.BLIND_SPEED_MULT[1] * 2 + 0.01, `walked ${h.x - 2.5}`);
  const b = mk(blindRoom, 6.5, 3.5, 6.5, 5.3); b.h.blindSkill = 1; moving(b.world);
  blindHunter(b.h, b.world.map, { x: 11.5, y: 3.5 }, 0, 2.5, () => 0.2);
  const { ev } = run(b.h, b.world, 0, 1);
  assert.ok(b.h.y > 3.8, `turned to the steps, y ${b.h.y}`);
  assert.ok(!ev.some((e) => e.type === 'hit' || e.type === 'miss'), 'no blow');
});

test('blind hard: hears a moving survivor in lunge range and, taking the risk, swings at the sound', () => {
  const { h, world } = mk(blindRoom, 5.5, 2.5, 7.5, 4.5); h.blindSkill = 2; moving(world);
  const r = () => 0.25; // under BLIND_RISK; the ear is off by (-1, -1): on his line to the survivor
  blindHunter(h, world.map, world.survivor, 0, 2.5, r);
  const ev = []; for (let now = 0; now < 1; now += 0.05) ev.push(...updateHunter(h, world, now, 0.05, r));
  assert.ok(ev.some((e) => e.type === 'hit'), 'blind blow lands');
});

test('blind hard: on a sound alone he swings only after two reads agree, and only if he takes the risk; otherwise he follows by ear', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 7.8, 3.5); h.blindSkill = 2; moving(world);
  blindHunter(h, world.map, world.survivor, 0, 2.5, () => 0.2);
  const first = updateHunter(h, world, 0, 0.05, () => 0.2);
  assert.ok(!h.lunge && !first.some((e) => e.type === 'hit'), 'one sound is not enough');
  const w = mk(blindRoom, 6.5, 3.5, 7.8, 3.5); w.h.blindSkill = 2; moving(w.world);
  blindHunter(w.h, w.world.map, w.world.survivor, 0, 2.5, () => 0.99);
  const ev = []; for (let now = 0; now < 0.8; now += 0.05) ev.push(...updateHunter(w.h, w.world, now, 0.05, () => 0.99)); // early: the white screen still hides him (no dim picture yet)
  assert.ok(!ev.some((e) => e.type === 'hit' || e.type === 'miss'), 'no risk taken: no blind swing');
  assert.ok(w.h.blindCue && w.h.blindGoal.x === w.h.blindCue.x && w.h.blindGoal.y === w.h.blindCue.y, 'but he heard him and follows the sound');
});

test('blind hard: a still survivor point-blank is not heard (only loud noise)', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 6.5, 5.0); h.blindSkill = 2;
  blindHunter(h, world.map, { x: 11.5, y: 3.5 }, 0, 2.5, () => 0.2);
  const { ev } = run(h, world, 0, 1);
  assert.ok(!ev.some((e) => e.type === 'hit' || e.type === 'miss'), 'standing still: silent');
});

test('blind easy: a dumb player ignores what he hears while blind', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 11.5, 3.5); h.blindSkill = 0;
  blindHunter(h, world.map, world.survivor, 0, 2.5, () => 0.2);
  world.noises.push({ x: 6.5, y: 5.5, t: 0.05, radius: 8 });
  const y0 = h.y; run(h, world, 0, 1);
  assert.ok(Math.abs(h.y - y0) < 0.1, `kept his way, y ${h.y}`);
});

test('blind hard: hearing is a rough guide, not a fix on the survivor', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 6.5, 5.3); h.blindSkill = 2; moving(world); h.recoverUntil = Infinity; // no swing here
  blindHunter(h, world.map, { x: 11.5, y: 3.5 }, 0, 2.5, () => 0.2);
  updateHunter(h, world, 0, 0.05, () => 0.99);
  assert.ok(Math.hypot(h.blindGoal.x - world.survivor.x, h.blindGoal.y - world.survivor.y) > 0.5, `heard ${JSON.stringify(h.blindGoal)}`);
  const g0 = { ...h.blindGoal }; world.survivor.x += 0.5;
  updateHunter(h, world, 0.1, 0.05, () => 0.99);
  assert.deepEqual(h.blindGoal, g0, 'not re-read every frame');
});

test('blind he still vaults a window and breaks a pallet on his way (not a statue)', () => {
  for (const skill of [0, 2]) {
    const w = mk(['#######', '#.....#', '###W###', '#.....#', '#######'], 3.5, 1.5, 3.5, 3.5); w.h.blindSkill = skill;
    blindHunter(w.h, w.world.map, w.world.survivor, 0, 3, () => 0.2); w.h.blindGoal = { x: 3.5, y: 3.5 };
    w.world.survivor = surv(99, 99); run(w.h, w.world, 0, 2.5);
    assert.ok(w.h.y > 2.5, `skill ${skill}: over the window, y ${w.h.y}`);
    const p = mk(['#######', '#.....#', '###D###', '#.....#', '#######'], 3.5, 1.5); p.h.blindSkill = skill;
    blindHunter(p.h, p.world.map, p.world.survivor, 0, 3, () => 0.2); p.h.blindGoal = { x: 3.5, y: 3.5 };
    const { ev } = run(p.h, p.world, 0, 2.9);
    assert.ok(ev.some((e) => e.type === 'palletBreak'), `skill ${skill}: breaks the pallet`);
  }
});

test('blind: the white screen fades, so late in the blindness medium/hard see a still survivor again; early not', () => {
  for (const skill of [1, 2]) {
    const early = mk(blindRoom, 3.5, 3.5, 7.5, 3.5); early.h.blindSkill = skill; early.h.dir = early.h.face = { x: 1, y: 0 }; early.h.recoverUntil = Infinity;
    blindHunter(early.h, early.world.map, { x: 3.5, y: 1.5 }, 0, 2.5, () => 0.2); early.h.blindGoal = { x: 3.5, y: 1.5 };
    run(early.h, early.world, 0, 0.3);
    assert.ok(early.h.y < 3.4, `skill ${skill}: early, no sight: y ${early.h.y}`);
    const late = mk(blindRoom, 3.5, 3.5, 7.5, 3.5); late.h.blindSkill = skill; late.h.dir = late.h.face = { x: 1, y: 0 }; late.h.recoverUntil = Infinity;
    blindHunter(late.h, late.world.map, { x: 3.5, y: 1.5 }, 0, 2.5, () => 0.2); late.h.blindGoal = { x: 3.5, y: 1.5 };
    run(late.h, late.world, 2.15, 0.3); // the screen clears only in the last quarter (BLIND_CLEAR_FROM)
    assert.deepEqual(late.h.blindGoal, { x: 7.5, y: 3.5 }, `skill ${skill}: late, sees him`);
  }
});

test('blinding him mid-chase does not end the chase', () => {
  const { h, world } = mk(blindRoom, 6.5, 3.5, 9.5, 3.5);
  h.state = 'chase'; h.lastSeen = { x: 9.5, y: 3.5 }; h.lastSeenAt = 0;
  blindHunter(h, world.map, world.survivor, 0, 2.5, () => 0.2);
  world.noises.push({ x: 9.5, y: 4.5, t: 0.1, radius: 8 });
  run(h, world, 0, 1);
  assert.equal(h.state, 'chase');
});

test('window 50/50 (medium/hard): equal ways round, he commits at once (no standing): to the landing if the survivor goes for the sill, and keeps it', instant(() => {
  const T = ['###########', '#.........#', '#..#####..#', '#....#....#', '#....W....#', '#....#....#', '#.........#', '###########'];
  const o = chasing(mk(T, 5.5, 1.5, 4.5, 4.5)), s = o.world.survivor; s.vx = 2; s.vy = 0; o.h.blindSkill = 1; // going for the sill
  for (let now = 0; now < 0.4; now += 0.05) tick(o, now);
  assert.ok(o.h.wg?.to && o.h.x > 6, `intercept, round the right end: ${o.h.x}`);
  s.vx = -2; for (let now = 0.4; now < 0.6; now += 0.05) tick(o, now); // a fake: too late, he is committed
  assert.ok(o.h.wg?.to, 'keeps his guess');
  for (const r of [0.2, 0.8]) { // standing: a 50/50 guess, never a wait
    const g = chasing(mk(T, 5.5, 1.5, 4.5, 4.5)); g.world.survivor.vx = 0; g.world.survivor.vy = 0; g.h.blindSkill = 2;
    for (let now = 0; now < 0.3; now += 0.05) tick(g, now, () => r);
    assert.ok(Math.abs(g.h.x - 5.5) > 0.5, `moves at once (r ${r}): ${g.h.x}`);
  }
  const e = chasing(mk(T, 5.5, 1.5, 4.5, 4.5)); e.world.survivor.vx = 0; e.world.survivor.vy = 0; e.h.blindSkill = 0; // easy: no 50/50
  tick(e, 0); assert.equal(e.h.wg ?? null, null);
}));

test('by a window medium/hard close in from the survivor open side, not over the T bar (author: he can just slip down); easy comes straight', instant(() => {
  const rows = ['###########', '#.........#', '#..#####..#', '#....W....#', '#....#....#', '#....#....#', '#.........#', '#.........#', '###########'];
  const go = (skill) => { // survivor in the corner under the bar, right of the stem window; he starts top left, above the bar
    const o = chasing(mk(rows, 2.5, 1.5, 6.5, 3.5)); o.h.blindSkill = skill; o.h.tricks = { plain: 1 };
    for (let now = 0; now < 4; now += 0.05) { tick(o, now, () => 0.9); if (Math.hypot(o.h.x - o.world.survivor.x, o.h.y - o.world.survivor.y) <= CONFIG.LUNGE_RANGE + 0.1 || o.h.lunge) break; }
    return o.h.y;
  };
  const [hard, mid, easy] = [go(2), go(1), go(0)];
  assert.ok(hard > 4 && mid > 4, `from below: hard y ${hard}, medium y ${mid}`);
  assert.ok(easy < 3.5, `easy over the bar: y ${easy}`);
}));

test('mid-lunge medium/hard swing round sharply at full speed, LUNGE_TURN_DEG a second (author: he flew past my juke); easy turns as before', () => {
  const rows = ['#'.repeat(12), ...Array(9).fill('#' + '.'.repeat(10) + '#'), '#'.repeat(12)];
  const go = (skill) => {
    const { h, world } = mk(rows, 5.5, 7.5, 5.5, 4.5), V = CONFIG.LUNGE_SPEED; h.blindSkill = skill; chaseAt(h, world.survivor);
    Object.assign(h, { vx: V, vy: 0, dir: { x: 1, y: 0 }, face: { x: 0, y: -1 }, lunge: { until: 0.7, accel: V / CONFIG.LUNGE_RAMP_TIME } });
    for (let now = 0; now < 0.25 - 1e-9; now += 1 / 60) updateHunter(h, world, now, 1 / 60, () => 0.5);
    return Math.atan2(-h.dir.y, h.dir.x) * 180 / Math.PI; // 90 = straight at him (north)
  };
  assert.ok(CONFIG.LUNGE_TURN_DEG * 0.25 >= 80);
  const [hard, mid, easy] = [go(2), go(1), go(0)];
  assert.ok(hard > 75 && mid > 75, `hard ${hard}, medium ${mid}`);
  assert.ok(easy < 60, `easy ${easy}`);
});

test('a lunge steers round a corner the survivor hugs (medium/hard, full-strength turn); easy does not turn enough', () => {
  const rows = ['##############', '#............#', '#............#', '#.......###..#', '#.......###..#', '#............#', '#............#', '##############'];
  const go = (skill) => {
    const { h, world } = mk(rows, 8.5, 5.5, 10.5, 5.5), s = world.survivor; h.blindSkill = skill; chaseAt(h, s); h.dir = h.face = { x: 1, y: 0 }; h.tricks = { plain: 1 }; h.reaction = 1e-9;
    for (let now = 0; now < 1.5; now += 1 / 60) {
      if (s.x < 11.3) { s.x = Math.min(11.3, s.x + CONFIG.SURVIVOR_SPEED / 60); s.vx = CONFIG.SURVIVOR_SPEED; s.vy = 0; } else { s.y -= CONFIG.SURVIVOR_SPEED / 60; s.vx = 0; s.vy = -CONFIG.SURVIVOR_SPEED; }
      const ev = updateHunter(h, world, now, 1 / 60, () => 0.5);
      if (ev.some((e) => e.type === 'hit' || e.type === 'miss')) return ev.find((e) => e.type === 'hit' || e.type === 'miss').type;
    }
    return 'none';
  };
  assert.deepEqual([go(2), go(1), go(0)], ['hit', 'hit', 'miss']);
});

test('window 50/50: no play at a blocked window; once picked, a vault or a no-show turns it into a plain rush, never a new guess', instant(() => {
  const T = ['###########', '#.........#', '#..#####..#', '#....#....#', '#....W....#', '#....#....#', '#.........#', '###########'];
  const b = chasing(mk(T, 5.5, 1.5, 4.5, 4.5)); b.world.survivor.vx = 2; b.world.survivor.vy = 0; b.h.blindSkill = 2; b.world.windowLocked = () => true;
  tick(b, 0); assert.equal(b.h.wg ?? null, null, 'blocked window: no 50/50');
  const o = chasing(mk(T, 5.5, 1.5, 4.5, 4.5)), s = o.world.survivor; s.vx = 2; s.vy = 0; o.h.blindSkill = 2;
  tick(o, 0); assert.ok(o.h.wg?.to, 'intercept');
  s.vault = { from: { x: 4.5, y: 4.5 }, to: { x: 6.5, y: 4.5 }, start: 0.05, until: 0.55 }; tick(o, 0.05);
  assert.equal(o.h.wg.to, null, 'he vaulted: just go for him');
  s.vault = null; s.x = 6.5; s.vx = 0; for (let now = 0.1; now < 0.6; now += 0.05) { tick(o, now); assert.equal(o.h.wg.to, null, `no new guess at ${now}`); }
}));


test('no pre-fire from behind the wall: still behind the crossbar, near the window, he keeps going round', instant(() => {
  const T = ['#########', '#.......#', '#..###..#', '#...W...#', '#...#...#', '#.......#', '#########'];
  const o = chasing(mk(T, 5.5, 1.5, 3.5, 3.5)), s = o.world.survivor; s.vx = 2; s.vy = 0; o.h.blindSkill = 2; // north of the crossbar, 2.2 from the window: in reach, but the wall is between
  o.h.wg = { key: '4,3', at: 0, to: { x: 5.5, y: 3.5 } };
  s.vault = { from: { x: 3.5, y: 3.5 }, to: { x: 5.5, y: 3.5 }, start: 0, sillAt: 0.2, until: 0.5, key: '4,3', kind: 'fast' };
  tick(o, 0.05);
  assert.ok(!o.h.lunge, 'no swing into the wall');
}));


test('intercept pre-fires the movement, not the blow: he goes to lunge range off the landing and swings only once the survivor is through', instant(() => {
  const T = ['###########', '#.........#', '#..#####..#', '#....#....#', '#....W....#', '#....#....#', '#.........#', '###########'];
  const o = chasing(mk(T, 5.5, 1.5, 4.6, 4.5)), s = o.world.survivor; s.vx = CONFIG.SURVIVOR_SPEED; s.vy = 0; o.h.blindSkill = 2;
  tick(o, 0);
  assert.ok(o.h.wg?.to && Math.abs(o.h.wg.to.x - (5.5 + 1 + CONFIG.WG_SPOT)) < 1e-9, `spot ${JSON.stringify(o.h.wg?.to)}`);
  s.vx = 0; o.h.x = 6.5 + CONFIG.WG_SPOT; o.h.y = 4.5; // there, the survivor still on the far side by the window
  tick(o, 0.05); assert.ok(!o.h.lunge, 'nothing to hit through the window yet');
}));

test('in a chase he keeps his eyes on a survivor he has a line to, not on where he walks', instant(() => {
  const o = chasing(mk(hall, 2.5, 1.5, 8.5, 1.5)); o.h.dir = o.h.face = { x: -1, y: 0 }; o.h.tricks = { plain: 1 };
  for (let now = 0; now < 0.8; now += 0.05) tick(o, now);
  assert.ok(o.h.face.x > 0.9, `looks at him: ${JSON.stringify(o.h.face)}`);
}));

test('a survivor just running is swung at only from LUNGE_RANGE, by all (author: he guessed too far ahead and swung where I turned away)', instant(() => {
  const go = (skill) => { const o = chasing(mk(hall, 2.5, 1.5, 2.5 + 3, 1.5)); o.h.blindSkill = skill; o.h.dir = o.h.face = { x: 1, y: 0 }; o.h.tricks = { plain: 1 };
    Object.assign(o.world.survivor, { vx: -CONFIG.SURVIVOR_WALK_SPEED, vy: 0 }); tick(o, 0); return !!o.h.lunge; };
  assert.ok(3 > CONFIG.LUNGE_RANGE);
  assert.deepEqual([go(2), go(1), go(0)], [false, false, false]);
}));

test('view cone is 120 degrees (author): 55 degrees off his face he sees you, 65 degrees off he does not', () => {
  const rows = ['#'.repeat(12), ...Array(9).fill('#' + '.'.repeat(10) + '#'), '#'.repeat(12)];
  const map = parseMap(rows), h = createHunter({ x: 5.5, y: 5.5 }); h.face = { x: 1, y: 0 };
  const at = (deg) => ({ x: 5.5 + 3 * Math.cos(deg * Math.PI / 180), y: 5.5 + 3 * Math.sin(deg * Math.PI / 180) });
  assert.equal(canSee(h, at(55), map), true);
  assert.equal(canSee(h, at(-55), map), true);
  assert.equal(canSee(h, at(65), map), false);
});

test('medium/hard: a fake is off once he sees the survivor (eyes on him); out of sight by a window he looks at the window, not along his way (author)', instant(() => {
  const o = chasing(mk(hall, 2.5, 1.5, 6.5, 1.5)); o.h.dir = o.h.face = { x: -1, y: 0 }; o.h.trick = { kind: 'fake', since: 0, follow: true };
  for (let now = 0; now < 0.6; now += 0.05) { o.h.trick = { kind: 'fake', since: now, follow: true }; tick(o, now); }
  assert.ok(o.h.face.x > 0.9, `fake, he sees him: eyes on him ${JSON.stringify(o.h.face)}`);
  const rows = ['#########', '#.......#', '#.......#', '####W####', '#.......#', '#########'];
  const w = chasing(mk(rows, 1.5, 1.5, 4.5, 4.5)); w.h.lastSeen = { x: 4.5, y: 2.5 }; w.h.lastSeenAt = 0; w.world.survivor.x = 99; w.world.survivor.y = 99; // he saw him at the window, now gone
  w.h.dir = w.h.face = { x: -1, y: 0 };
  for (let now = 0; now < 0.5; now += 0.05) tick(w, now);
  const a = Math.atan2(2.5 - w.h.y, 4.5 - w.h.x), f = Math.atan2(w.h.face.y, w.h.face.x);
  assert.ok(Math.abs(Math.atan2(Math.sin(a - f), Math.cos(a - f))) < 0.3, `looks at the window: face ${JSON.stringify(w.h.face)}, pos ${w.h.x},${w.h.y}`);
}));

test('just after a double-back he keeps the side he goes round, even if the other way gets much shorter; after the cooldown he switches', instant(() => {
  const rows = ['##########', '#........#', '#.######.#', '#.######.#', '#.######.#', '#........#', '##########'];
  const go = (cool) => {
    const o = mk(rows, 1.5, 4.5, 99, 99); Object.assign(o.h, { state: 'chase', lastSeen: { x: 8.5, y: 4.5 }, lastSeenAt: 0, lastSeenDir: null, via: { x: 1.5, y: 2.5 }, doubleBackUntil: cool ? 9 : -1, face: { x: 0, y: -1 }, dir: { x: 0, y: -1 } });
    const y0 = o.h.y; tick(o, 0.05); return o.h.y - y0;
  };
  assert.ok(go(true) < 0, 'keeps going up round the top');
  assert.ok(go(false) > 0, 'cooldown over: the much shorter way along the bottom');
}));

test('on foot he turns like the survivor, no sliding on ice: a reversal at full speed heads back at once, speed regained in HUNTER_ACCEL_TIME (author)', () => {
  const rows = ['#'.repeat(14), '#' + '.'.repeat(12) + '#', '#'.repeat(14)];
  const o = chasing(mk(rows, 7.5, 1.5, 3.5, 1.5)); Object.assign(o.h, { vx: CONFIG.HUNTER_SPEED, vy: 0, dir: { x: 1, y: 0 }, face: { x: -1, y: 0 }, tricks: { plain: 1 } }); // running east, the survivor behind him
  const h = o.h, x0 = h.x; tick(o, 0);
  assert.ok(h.x <= x0, `no slide on past the turn: ${x0} -> ${h.x}`);
  assert.ok(CONFIG.HUNTER_ACCEL_TIME <= CONFIG.SURVIVOR_ACCEL_TIME);
});

test('a rush he chose in the window 50/50 is not overridden by closing in from the open side; with a straight way to him he just rushes (author: he did not finish the rush, doubled back)', instant(() => {
  const rows = ['###########', '#.........#', '#..#####..#', '#....W....#', '#....#....#', '#....#....#', '#.........#', '#.........#', '###########'];
  const o = chasing(mk(rows, 2.5, 1.5, 6.5, 3.5)); o.h.tricks = { plain: 1 }; o.h.wg = { key: '5,3', at: 0, to: null }; // committed: rush
  for (let now = 0; now < 0.5; now += 0.05) tick(o, now, () => 0.9);
  assert.ok(o.h.x > 3.5 && o.h.y < 2.2, `rush over the top, the short way: ${o.h.x},${o.h.y}`);
  const w = chasing(mk(rows, 6.5, 6.5, 6.5, 3.5)); w.h.tricks = { plain: 1 }; w.h.face = w.h.dir = { x: 0, y: -1 };
  tick(w, 0, () => 0.9);
  const a = Math.atan2(w.h.y - 6.5, w.h.x - 6.5) * 180 / Math.PI;
  assert.ok(Math.abs(a + 90) < 15, `straight at him: ${a}`);
}));

test('medium/hard judge whether the survivor makes the pallet: a blow (lunge tip + hit range) lands before the drop: run him down; too far: the usual roll (author)', instant(() => {
  const rows = ['####################', '#.........P........#', '####################'];
  const go = (hx, skill = 2) => {
    const o = chasing(mk(rows, hx, 1.5, 9.3, 1.5)); o.h.blindSkill = skill; Object.assign(o.world.survivor, { vx: CONFIG.SURVIVOR_SPEED, vy: 0, running: true });
    Object.assign(o.h, { vx: CONFIG.HUNTER_SPEED, vy: 0, dir: { x: 1, y: 0 }, face: { x: 1, y: 0 } });
    tick(o, 0, () => 0.5); return o.h.palletRoll?.kind; // 0.5: respect by the roll, no judging error
  };
  assert.equal(go(7.1), "pressure");
  assert.equal(go(1.5), 'respect');
  assert.equal(go(7.1, 0), "respect", "easy does not judge");
}));

test('window lunge at a survivor vaulting toward him: timed with the reach the blow really has (over the sill only while the window is between them), no miss (author)', instant(() => {
  const rows = ['#######', '#..#..#', '#..#..#', '#..#..#', '#..W..#', '#..#..#', '#.....#', '#######'];
  const res = [];
  for (const [hx, hy] of [[1.5, 1.5], [2.5, 1.5], [1.5, 2.2], [2.2, 1.2]]) {
    const { h, world } = mk(rows, hx, hy, 4.5, 4.5), s = world.survivor; chaseAt(h, s); h.tricks = { plain: 1 };
    Object.assign(h, { vx: 0, vy: CONFIG.HUNTER_SPEED, dir: { x: 0, y: 1 }, face: { x: 0, y: 1 } });
    s.vault = { from: { x: 4.5, y: 4.5 }, sill: { x: 3.5, y: 4.5 }, to: { x: 2.5, y: 4.5 }, start: 0, sillAt: 1 / CONFIG.SURVIVOR_SPEED, until: 1 / CONFIG.SURVIVOR_SPEED + CONFIG.VAULT_TIME_FAST, key: '3,4', kind: 'fast' };
    let out = 'none';
    for (let now = 0; now < 1.6 && out === 'none'; now += 0.05) {
      const v = s.vault;
      if (v && now >= v.until) { Object.assign(s, v.to); s.vault = null; }
      else if (v) { const [a, b, u] = now < v.sillAt ? [v.from, v.sill, (now - v.start) / (v.sillAt - v.start)] : [v.sill, v.to, (now - v.sillAt) / (v.until - v.sillAt)]; s.x = a.x + (b.x - a.x) * u; s.y = a.y + (b.y - a.y) * u; }
      if (!s.vault) { s.y = Math.min(6.5, s.y + CONFIG.SURVIVOR_SPEED * 0.05); s.vx = 0; s.vy = CONFIG.SURVIVOR_SPEED; } // landed: runs down
      const e = updateHunter(h, world, now, 0.05, () => 0.99).find((e) => e.type === 'hit' || e.type === 'miss');
      if (e) out = e.type;
    }
    res.push(out);
  }
  assert.ok(!res.includes("miss"), JSON.stringify(res));
}));

test('medium/hard, in a chase out of sight: the camera stays on the survivor he hears, not on the way he walks (author: he rounds a corner turned away)', () => {
  const rows = ['###############', '#.............#', '#.............#', '#.............#', '#...####W###..#', '#.............#', '#.............#', '###############'];
  for (const skill of [1, 2]) {
    const { h, world, map } = mk(rows, 9.5, 5.5, 9.5, 2.5);
    chaseAt(h, world.survivor); Object.assign(h, { face: { x: 1, y: 0 }, dir: { x: 1, y: 0 }, tricks: { plain: 1 }, blindSkill: skill });
    assert.ok(!hasLineOfSight(map, h, world.survivor));
    run(h, world, 0, 0.6);
    const to = Math.atan2(world.survivor.y - h.y, world.survivor.x - h.x), f = Math.atan2(h.face.y, h.face.x);
    assert.ok(Math.abs(Math.atan2(Math.sin(to - f), Math.cos(to - f))) < 0.35, `skill ${skill}: face ${JSON.stringify(h.face)} at ${h.x.toFixed(2)},${h.y.toFixed(2)}`);
  }
});

test('the way round flickers no more: an equal way a row over keeps his side, a vault to the far side voids it (author: the path flickered, he stood shaking)', () => {
  const rows = ['###############', '#.............#', '#.............#', '#.............#', '#...####W###..#', '#.............#', '#.............#', '#.............#', '###############'];
  for (const [hx, hy] of [[10.5, 3.5], [11.5, 3.5], [12.0, 4.2]]) {
    const { h, world } = mk(rows, hx, hy, 8.5, 3.5);
    const s = world.survivor;
    chaseAt(h, s); Object.assign(h, { face: { x: -1, y: 0 }, dir: { x: -1, y: 0 }, tricks: { plain: 1 }, via: { x: 8.5, y: 3.5 }, doubleBackUntil: 10, chaseSince: 0 });
    s.vault = { from: { x: 8.5, y: 3.5 }, to: { x: 8.5, y: 5.5 }, start: 0, until: CONFIG.VAULT_TIME_FAST, pallet: false, key: '8,4' };
    let longest = 0;
    run(h, world, 0, 3.5, 1 / 60, (now) => { longest = Math.max(longest, h.path?.length ?? 0); if (s.vault && now >= s.vault.until) { s.vault = null; Object.assign(s, { x: 8.5, y: 7.5 }); } });
    assert.ok(longest <= 10, `from ${hx},${hy}: a ${longest}-tile way round the far side`);
    assert.ok(Math.hypot(h.x - s.x, h.y - s.y) < 2, `from ${hx},${hy}: stuck at ${h.x.toFixed(2)},${h.y.toFixed(2)}`);
  }
});

test('the rush reads the vault the survivor can make (author): fast only with a straight run-up at the window, else medium, or a turn and run-up from far enough', async () => {
  const { vaultSafe } = await import('../src/hunter.js');
  const w = { x: 5.5, y: 4.5 }, V = CONFIG.SURVIVOR_SPEED, turn = CONFIG.SURVIVOR_STOP_TIME + CONFIG.SURVIVOR_ACCEL_TIME / 2;
  const at = (d, extra) => ({ x: 5.5 - d, y: 4.5, vx: V, vy: 0, running: true, ...extra });
  assert.equal(vaultSafe(at(1, { runup: 1 }), w), CONFIG.VAULT_TIME_FAST, 'run-up made: fast');
  assert.equal(vaultSafe(at(1, { runup: 0 }), w), CONFIG.VAULT_TIME_MEDIUM, 'a dash from 1 tile: medium (a step back costs more)');
  assert.ok(Math.abs(vaultSafe(at(2.5, { vx: 0, running: false }), w) - (CONFIG.VAULT_TIME_FAST + turn)) < 1e-9, 'standing far enough: a turn and a fast vault');
  assert.equal(vaultSafe(at(2.5, { vx: -V }), w), CONFIG.VAULT_TIME_FAST + turn, 'running away from far enough: turn round for a fast vault');
  assert.equal(vaultSafe(at(1, { vx: 0, running: false }), w), CONFIG.VAULT_TIME_MEDIUM, 'standing by the window: medium');
});

test('window 50/50 fake (author, drawing T): the light and a step or two show the rush round to the survivor; he vaults, the hunter turns at once and goes round to the landing', () => {
  const rows = ['#########', '#.......#', '#.#####.#', '#...#...#', '#...W...#', '#...#...#', '#.......#', '#########'];
  const { h, world, map } = mk(rows, 4.5, 1.5, 3.5, 4.5), s = world.survivor;
  chaseAt(h, s); Object.assign(h, { face: { x: 0, y: 1 }, dir: { x: 0, y: 1 }, tricks: { plain: 1 }, blindSkill: 2 });
  Object.assign(s, { vx: 0, vy: 0 });
  const r = () => 0.9; let now = 0;
  for (; now < 0.6; now += 1 / 60) updateHunter(h, world, now, 1 / 60, r);
  assert.ok(h.wg?.fake, JSON.stringify(h.wg));
  assert.ok(h.face.x < -0.5, `light along the way round to him: ${JSON.stringify(h.face)}`);
  assert.ok(h.x < 4.5 && h.x > 4.5 - 1.6, `a step or two that way, no further: ${h.x.toFixed(2)}`);
  s.vault = { from: { x: 3.5, y: 4.5 }, to: { x: 5.5, y: 4.5 }, start: now, until: now + CONFIG.VAULT_TIME_FAST, pallet: false, key: '4,4' };
  const x0 = h.x, t0 = now;
  for (; now < t0 + 1.2; now += 1 / 60) { if (s.vault && now >= s.vault.until) { Object.assign(s, s.vault.to); s.vault = null; } updateHunter(h, world, now, 1 / 60, r); }
  assert.ok(h.x > x0 + 1.5, `round to the landing: ${h.x.toFixed(2)},${h.y.toFixed(2)}`);
});

test('a chase that picks up again within CHASE_RESUME_WINDOW s goes on with the same give-up clock; later, or after giving up, it starts afresh (author)', () => {
  for (const [gap, since] of [[5, 0], [15, 55]]) {
    const o = giveUpAt();
    updateHunter(o.h, o.world, 40, 0.05, rng); // still in the chase at 40
    Object.assign(o.h, { state: 'patrol', target: null }); // lost him
    updateHunter(o.h, o.world, 40 + gap, 0.05, rng);
    assert.equal(o.h.state, 'chase');
    assert.equal(o.h.chaseSince, since, `gap ${gap}`);
  }
  const o = giveUpAt();
  updateHunter(o.h, o.world, CONFIG.CHASE_GIVE_UP, 0.05, rng);
  assert.equal(o.h.state, 'patrol');
  o.h.ignoreUntil = -Infinity;
  updateHunter(o.h, o.world, CONFIG.CHASE_GIVE_UP + 1, 0.05, rng);
  assert.equal(o.h.state, 'chase');
  assert.equal(o.h.chaseSince, CONFIG.CHASE_GIVE_UP + 1, 'after giving up: a fresh clock');
});
