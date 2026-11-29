import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { CONFIG } from '../src/config.js';
import { createGame, step } from '../src/game.js';
import { canSee } from '../src/hunter.js';
import { render } from '../src/render.js';
import { MAP_ROWS } from '../src/map-data.js';

const rows = ['############', '#S...L....H#', '#..........#', '#.........E#', '############'];
const mk = (hunter = false) => {
  const g = createGame({ map: parseMap(rows), tasks: [{ id: 't', buggy: 'b', level: 1 }], rng: () => 0.5 });
  if (!hunter) g.hunterAt = Infinity;
  Object.assign(g.survivor, { x: 5.5, y: 2.5 });
  return g;
};
const idle = { dx: 0, dy: 0, run: false, vault: false, interact: false, editorGenId: null };
const E = { ...idle, interact: true };
const run = (g, t, input = idle) => { for (let i = 0; i < Math.round(t / 0.05); i++) step(g, input, 0.05); };
const types = (g) => g.events.map((e) => e.type);

test('locker: E walking in takes 1 s and is quiet; E inside climbs out in 0.5 s in front of the door', () => {
  const g = mk();
  step(g, E, 0.05); step(g, idle, 0.05);
  assert.equal(g.survivor.locker.phase, 'enter');
  run(g, CONFIG.LOCKER_ENTER_SLOW - 0.15);
  assert.equal(g.survivor.locker.phase, 'enter');
  run(g, 0.1);
  assert.equal(g.survivor.locker.phase, 'in');
  assert.equal(g.noises.length, 0);
  assert.ok(types(g).includes('lockerIn'));
  run(g, 1, { ...idle, dx: 1 }); // can't move inside
  assert.deepEqual([g.survivor.x, g.survivor.y], [5.5, 2.5]);
  step(g, E, 0.05); step(g, idle, 0.05);
  assert.equal(g.survivor.locker.phase, 'exit');
  run(g, CONFIG.LOCKER_EXIT);
  assert.equal(g.survivor.locker, null);
  assert.deepEqual([g.survivor.x, g.survivor.y], [5.5, 2.5]);
  assert.equal(g.noises.length, 0);
});

test('locker: E only on the door side, within reach', () => {
  const g = mk(); Object.assign(g.survivor, { x: 4.5, y: 1.5 }); // beside it, not in front
  step(g, E, 0.05);
  assert.equal(g.survivor.locker ?? null, null);
});

test('locker: running in takes 0.5 s and the hunter hears the exact spot', () => {
  const g = mk(true);
  g.survivor.fastV = { vx: 0, vy: -CONFIG.SURVIVOR_SPEED, t: 0 };
  step(g, E, 0.05);
  assert.equal(g.survivor.locker.until - g.survivor.locker.start, CONFIG.LOCKER_ENTER_FAST);
  const n = g.noises.at(-1);
  assert.deepEqual([n.x, n.y, n.radius, n.lockerId], [5.5, 2.5, Infinity, 'l0']);
});

test('in a locker: invisible, no scratches, the moan is heard at half radius', () => {
  const g = mk(true);
  step(g, E, 0.05); run(g, 1.1);
  run(g, 1, { ...idle, dx: 1, run: true });
  assert.equal(g.scratches.length, 0);
  const h = { x: 5.5, y: 4.5 - 1, face: { x: 0, y: -1 } };
  assert.equal(canSee(h, g.survivor, g.map), false);
  g.survivor.hits = 1; g.nextMoanAt = g.now;
  run(g, 0.05);
  assert.equal(g.noises.at(-1).radius, CONFIG.MOAN_NOISE_RADIUS * CONFIG.LOCKER_MOAN_MULT);
});

test('hunter hears a loud locker entry, opens it in 1 s and grabs the survivor: lost', () => {
  const g = mk(true); g.hunter.state = 'search'; g.hunter.search = { points: [{ x: 10.5, y: 3.5 }], until: 99, lookUntil: null };
  g.survivor.fastV = { vx: 0, vy: -CONFIG.SURVIVOR_SPEED, t: 0 };
  step(g, E, 0.05);
  run(g, 0.1);
  assert.equal(g.hunter.opening?.lockerId, 'l0');
  let creak = false;
  for (let i = 0; i < 200 && g.status === 'playing'; i++) { step(g, idle, 0.05); creak ||= types(g).includes('lockerCreak'); g.events.length = 0; }
  assert.ok(creak);
  assert.equal(g.status, 'lost');
});

test('hunter opens an empty locker: nothing happens, he goes on', () => {
  const g = mk(true);
  g.hunter.opening = { lockerId: 'l0', until: null };
  Object.assign(g.survivor, { x: 1.5, y: 3.5 });
  g.hunter.face = { x: 1, y: 0 };
  for (let i = 0; i < 100 && g.hunter.opening; i++) step(g, idle, 0.05);
  assert.equal(g.hunter.opening, null);
  assert.equal(g.status, 'playing');
});

test('hunter right beside a survivor climbing in grabs: lost', () => {
  const g = mk(true); Object.assign(g.hunter, { x: 6.3, y: 2.5 });
  step(g, E, 0.05);
  assert.equal(g.status, 'lost');
  assert.ok(types(g).includes('grab'));
});

test('render: lockers, a hidden survivor and an opening door draw without errors', () => {
  const ctx = new Proxy({ canvas: { width: 960, height: 640 } }, { get: (o, k) => k in o ? o[k] : k === 'createRadialGradient' || k === 'measureText' ? () => ({ addColorStop() {}, width: 10 }) : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  const g = createGame({ map: parseMap(MAP_ROWS), tasks: [{ id: 't', buggy: 'b', level: 1 }], rng: () => 0.5 });
  const l = g.map.lockers[2];
  Object.assign(g.survivor, { x: l.x + l.face.x, y: l.y + l.face.y, locker: { id: l.id, phase: 'in' } });
  g.hunter.opening = { lockerId: l.id, until: g.now + 0.5 };
  assert.doesNotThrow(() => render(ctx, g, {}));
});

test('render: HUD shows item rarity', () => {
  const ctx = new Proxy({ canvas: { width: 960, height: 640 } }, { get: (o, k) => k in o ? o[k] : k === 'createRadialGradient' || k === 'measureText' ? () => ({ addColorStop() {}, width: 10 }) : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  const g = createGame({ map: parseMap(MAP_ROWS), tasks: [{ id: 't', buggy: 'b', level: 1 }], rng: () => 0.5 });
  for (const item of [{ kind: 'flashlight', rarity: 1, charges: 3 }, { kind: 'medkit', charges: 1 }, { kind: 'toolbox', rarity: 2, charges: 5 }]) {
    g.survivor.item = item; assert.doesNotThrow(() => render(ctx, g, {}));
  }
});

test('hunter who watched a slow walk-in opens that locker: lost', () => {
  const g = mk(true); Object.assign(g.hunter, { x: 9.5, y: 2.5, face: { x: -1, y: 0 }, dir: { x: -1, y: 0 } });
  step(g, E, 0.05);
  for (let i = 0; i < 200 && g.status === 'playing'; i++) step(g, idle, 0.05);
  assert.equal(g.status, 'lost');
  assert.ok(types(g).includes('grab'));
});

test('after an empty locker he searches on, not idles in investigate', () => {
  const g = mk(true); Object.assign(g.survivor, { x: 10.5, y: 3.5 });
  g.hunter.face = g.hunter.dir = { x: -1, y: 0 }; // already facing the locker: turning round he would sweep the survivor
  g.hunter.opening = { lockerId: 'l0', until: null }; g.hunter.state = 'investigate'; g.hunter.target = { x: 5.5, y: 2.5 };
  for (let i = 0; i < 100 && g.hunter.opening; i++) step(g, idle, 0.05);
  assert.equal(g.hunter.state, 'search');
  assert.ok(g.hunter.search.opened.has('l0'));
});

test('search: a seen generator with progress sends him to lockers within LOCKER_SEARCH_RADIUS, nearest first, each once', () => {
  const r = ['##########', '#L..L....#', '#........#', '#.G.....H#', '#S......E#', '##########'];
  const g = createGame({ map: parseMap(r), tasks: [{ id: 't', buggy: 'b', level: 1 }], rng: () => 0.5 });
  g.gens[0].stage = 1; Object.assign(g.survivor, { x: 1.5, y: 4.5, locker: { id: 'elsewhere', phase: 'in' } }); // unseen, unheard
  const h = g.hunter; Object.assign(h, { x: 4.5, y: 3.5, state: 'search', face: { x: 0, y: -1 }, dir: { x: 0, y: -1 }, lastSeenAt: -99 });
  h.search = { points: [{ x: 7.5, y: 2.5 }], until: 99, lookUntil: null, opened: new Set() };
  const opened = [];
  for (let i = 0; i < 400; i++) { step(g, idle, 0.05); for (const e of g.events) if (e.type === 'lockerCreak') opened.push(h.opening.lockerId); g.events.length = 0; }
  assert.deepEqual(opened, ['l0', 'l1']); // l0 is nearer the generator
});

test('corner locker: he climbs out clear of the lockers and walls, onto the diagonal tile, and can walk', async () => {
  const { canWalk } = await import('../src/map.js');
  const g = createGame({ map: parseMap(MAP_ROWS), tasks: [{ id: 't', buggy: 'b', level: 1 }], rng: () => 0.5 });
  g.hunterAt = Infinity;
  const l = g.map.lockers.find((q) => q.face.x && q.face.y);
  Object.assign(g.survivor, { x: l.x + l.face.x, y: l.y + l.face.y });
  step(g, E, 0.05); step(g, idle, 0.05); run(g, 1.1);
  assert.deepEqual([g.survivor.locker.phase, g.survivor.locker.id], ['in', l.id]); // the door he stands at, not the nearer neighbour
  step(g, E, 0.05); step(g, idle, 0.05); run(g, CONFIG.LOCKER_EXIT);
  assert.equal(g.survivor.locker, null);
  assert.deepEqual([g.survivor.x, g.survivor.y], [l.x + Math.sign(l.face.x), l.y + Math.sign(l.face.y)]);
  assert.ok(canWalk(g.map, g.survivor, g.survivor, CONFIG.ENTITY_RADIUS));
  const y0 = g.survivor.y; run(g, 0.5, { ...idle, dy: 1 });
  assert.ok(g.survivor.y > y0 + 0.3);
});

test('narrow locker: LOCKER_W along the wall, LOCKER_D deep, back flush to the wall band, for bodies and sight; BFS still sees a solid tile (spec: playtest p.3, shadow fix)', async () => {
  const { canWalk, hasLineOfSight, isSolid } = await import('../src/map.js');
  const m = parseMap(rows), r = CONFIG.ENTITY_RADIUS, back = 1.5 - (1 - CONFIG.WALL_THICKNESS / 2), front = back + CONFIG.LOCKER_D, side = 5.5 - CONFIG.LOCKER_W / 2;
  assert.ok(CONFIG.LOCKER_W > CONFIG.LOCKER_D, 'a long narrow box, not a square');
  assert.ok(canWalk(m, { x: 5.5, y: front + 0.02 + r }, { x: 5.5, y: front + 0.02 + r }, r), 'just in front');
  assert.ok(!canWalk(m, { x: 5.5, y: front + r - 0.05 }, { x: 5.5, y: front + r - 0.05 }, r), 'into the front');
  assert.ok(canWalk(m, { x: side - r - 0.02, y: front - 0.05 }, { x: side - r - 0.02, y: front - 0.05 }, r), 'beside it');
  assert.ok(!canWalk(m, { x: 5.5, y: back + r - 0.05 }, { x: 5.5, y: back + r - 0.05 }, r), 'no gap behind it');
  assert.ok(hasLineOfSight(m, { x: 4.5, y: front + 0.1 }, { x: 6.5, y: front + 0.1 }), 'in front of the cabinet: seen');
  assert.ok(!hasLineOfSight(m, { x: 4.5, y: front - 0.1 }, { x: 6.5, y: front - 0.1 }), 'through the cabinet: blocked');
  assert.ok(isSolid(m, 5, 1));
});

test('Shift+E inside climbs out in LOCKER_EXIT_FAST and is loud at the exact spot; plain E stays quiet', () => {
  const g = mk(true); // the hunter must be present, or noises are dropped
  step(g, E, 0.05); step(g, idle, 0.05); run(g, CONFIG.LOCKER_ENTER_SLOW);
  assert.equal(g.survivor.locker.phase, 'in');
  step(g, { ...E, run: true }, 0.05);
  assert.ok(Math.abs(g.survivor.locker.until - g.survivor.locker.start - CONFIG.LOCKER_EXIT_FAST) < 1e-9);
  const loud = g.noises.filter((n) => n.radius === Infinity);
  assert.equal(loud.length, 1);
  assert.deepEqual([loud[0].x, loud[0].y, loud[0].lockerId], [g.survivor.x, g.survivor.y, undefined]);
  g.hunterAt = Infinity; step(g, idle, 0.05); run(g, CONFIG.LOCKER_EXIT_FAST); // he'd grab him climbing out
  assert.equal(g.status, 'playing'); assert.equal(g.survivor.locker, null);
});

test('Тихо й швидко: a fast locker entry is silent, a fast exit within 30 s is loud; without the perk both are loud', () => {
  const loudCount = (perks) => {
    const g = mk(true); g.perks = new Set(perks); g.hunter.x = 1.5; g.hunter.y = 3.5; g.hunter.state = 'idle';
    g.survivor.fastV = { vx: 0, vy: -CONFIG.SURVIVOR_SPEED, t: 0 };
    step(g, E, 0.05); const enter = g.noises.filter((n) => n.radius === Infinity).length;
    g.noises.length = 0; g.hunterAt = Infinity; step(g, idle, 0.05); run(g, 2); // past NOISE_DEDUP
    g.hunterAt = 0; step(g, { ...E, run: true }, 0.05);
    return [enter, g.noises.filter((n) => n.radius === Infinity).length];
  };
  assert.deepEqual(loudCount(['quietVault']), [0, 1]);
  assert.deepEqual(loudCount([]), [1, 1]);
});

test('render: perk icons with each perk, on cooldown and while exhausted draw without errors', () => {
  const ctx = new Proxy({ canvas: { width: 960, height: 640 } }, { get: (o, k) => k in o ? o[k] : k === 'createRadialGradient' || k === 'measureText' ? () => ({ addColorStop() {}, width: 10 }) : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  const all = ['debugger', 'ironWill', 'technician', 'sprint', 'lightStep', 'quietVault', 'selfHeal', 'spineChill', 'adrenaline', 'treasure', 'codeReview', 'lightFoot', 'pathfinder'];
  for (const perks of [[], ...all.map((p) => [p]), ['quietVault', 'sprint', 'treasure']]) {
    const g = createGame({ map: parseMap(MAP_ROWS), tasks: [{ id: 't', buggy: 'b', level: 1 }], rng: () => 0.5, perks });
    g.now = 5;
    assert.doesNotThrow(() => render(ctx, g, {}));
    g.quietVaultAt = 1; g.exhaustLeft = 12;
    assert.doesNotThrow(() => render(ctx, g, {}));
  }
});

test('climbing out right beside him is no grab: he can only hit (full health jumps out and lives)', () => {
  const g = mk(true); step(g, E, 0.05); run(g, 1.1); // in
  Object.assign(g.hunter, { x: 6.3, y: 2.5 }); // right beside the door
  step(g, idle, 0.05); step(g, E, 0.05); run(g, CONFIG.LOCKER_EXIT);
  assert.equal(g.survivor.locker, null);
  assert.ok(!types(g).includes('grab'));
  assert.equal(g.status, 'playing');
});

test('while he is opening a locker he does nothing else: no grab of a survivor climbing in beside him', () => {
  const g = mk(true); Object.assign(g.hunter, { x: 6.3, y: 2.5, opening: { lockerId: 'l0', until: g.now + 1 } });
  step(g, E, 0.05);
  assert.ok(!types(g).includes('grab'));
});

test('walking to a locker he drops it when he sees the survivor and chases', () => {
  const g = mk(true); Object.assign(g.survivor, { x: 9.5, y: 2.5 });
  Object.assign(g.hunter, { x: 7.5, y: 2.5, face: { x: 1, y: 0 }, dir: { x: 1, y: 0 }, opening: { lockerId: 'l0', until: null } });
  step(g, idle, 0.05);
  assert.equal(g.hunter.opening, null);
  assert.equal(g.hunter.state, 'chase');
});

test('once he has started opening a locker, seeing the survivor does not stop him', () => {
  const g = mk(true); Object.assign(g.survivor, { x: 9.5, y: 2.5 });
  Object.assign(g.hunter, { x: 5.5, y: 3.5, face: { x: 1, y: 0 }, dir: { x: 1, y: 0 }, opening: { lockerId: 'l0', until: g.now + 0.5 } });
  step(g, idle, 0.05);
  assert.equal(g.hunter.opening?.lockerId, 'l0');
});

test('locker at a wall end slides so it never overhangs; a corner locker touches both walls and fills the corner behind it', async () => {
  const { lockerGeom } = await import('../src/map.js');
  const m = parseMap(MAP_ROWS), h = CONFIG.WALL_THICKNESS / 2;
  const end = m.lockers.find((l) => l.x === 43.5 && l.y === 10.5); // wall (44,10) is the bottom end of its wall
  assert.ok(Math.max(...lockerGeom(m, end).pts.map((p) => p[1])) <= 10.5 + h + 1e-9, 'no overhang past the wall end');
  for (const [x, y] of [[7.5, 11.5], [36.5, 30.5]]) { // a short wall end 'e' above (author: the locker sat in the generator): the wall goes on, centred
    const l = m.lockers.find((q) => q.x === x && q.y === y);
    assert.ok(Math.abs(lockerGeom(m, l).y - y) < 1e-9, `locker ${x},${y} centred`);
  }
  const mid = m.lockers.find((l) => l.x === 9.5 && l.y === 28.5); // wall runs on both sides: centred
  assert.ok(Math.abs(lockerGeom(m, mid).y - 28.5) < 1e-9);
  const corner = m.lockers.find((l) => l.face.x && l.face.y), g = lockerGeom(m, corner), back = 1 - h;
  const sx = Math.sign(corner.face.x), sy = Math.sign(corner.face.y);
  assert.ok(g.tri.some(([x]) => Math.abs(x - (corner.x - sx * back)) < 1e-9) && g.tri.some(([, y]) => Math.abs(y - (corner.y - sy * back)) < 1e-9), 'back corners on both wall bands');
});

test('a moan from inside a locker: the hunter within earshot opens that locker and grabs (DBD)', () => {
  const g = mk(); step(g, E, 0.05); run(g, 1.1); g.hunterAt = g.now; // he turns up only once the survivor is inside: he never saw the walk-in
  assert.equal(g.survivor.locker.phase, 'in');
  Object.assign(g.hunter, { x: 7.5, y: 2.5, state: 'patrol' });
  g.survivor.hits = 1; g.nextMoanAt = g.now;
  run(g, 0.1);
  assert.equal(g.hunter.opening?.lockerId, 'l0');
  run(g, 5);
  assert.equal(g.status, 'lost');
});

test('locker: Shift held at the door makes it a fast (loud) entry at once, no run needed (author)', () => {
  const g = mk(true);
  step(g, { ...E, run: true }, 0.05);
  assert.equal(g.survivor.locker.until - g.survivor.locker.start, CONFIG.LOCKER_ENTER_FAST);
  assert.equal(g.noises.at(-1).radius, Infinity);
});
