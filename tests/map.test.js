import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap, solidRects, isSolid, hasLineOfSight, findPath, moveWithCollision, canWalk } from '../src/map.js';
import { MAP_ROWS } from '../src/map-data.js';
import { CONFIG } from '../src/config.js';
import { hunterCost } from '../src/hunter.js';

const small = parseMap([
  '#######',
  '#S..W.#',
  '#.#.#G#',
  '#H#.#V#',
  '#####X#',
  '#######',
]);

test('parseMap finds objects', () => {
  assert.equal(small.w, 7);
  assert.equal(small.h, 6);
  assert.deepEqual(small.gates, [{ id: 'x0', tiles: [[5, 4]], x: 5.5, y: 4.5, lever: { x: 5.5, y: 3.5 } }]);
  assert.deepEqual(parseMap(['#####', '#.V.#', '#XXX#', '#...#']).gates, [{ id: 'x0', tiles: [[1, 2], [2, 2], [3, 2]], x: 2.5, y: 2.5, lever: { x: 2.5, y: 1.5 } }]);
  assert.ok(isSolid(small, 5, 4));
  assert.deepEqual(small.survivorSpawn, { x: 1.5, y: 1.5 });
  assert.deepEqual(small.hunterSpawn, { x: 1.5, y: 3.5 });
  assert.deepEqual(small.gens, [{ id: 'g0', x: 5.5, y: 2.5 }]);
  assert.deepEqual(small.windows, [{ key: '4,1', x: 4.5, y: 1.5 }]);
});

test('gen ids in reading order', () => {
  const m = parseMap(['#####', '#GSG#', '#####']);
  assert.deepEqual(m.gens.map((g) => g.id), ['g0', 'g1']);
});

test('isSolid', () => {
  assert.ok(isSolid(small, 0, 0));
  assert.ok(isSolid(small, 5, 2));
  assert.ok(isSolid(small, -1, 1));
  assert.ok(!isSolid(small, 4, 1));
});

test('line of sight', () => {
  assert.ok(hasLineOfSight(small, { x: 1.5, y: 1.5 }, { x: 5.5, y: 1.5 }));
  assert.ok(hasLineOfSight(small, { x: 1.5, y: 1.5 }, { x: 1.5, y: 3.5 }));
  assert.ok(!hasLineOfSight(small, { x: 1.5, y: 2.5 }, { x: 3.5, y: 2.5 }));
});

test('findPath around wall, null when sealed, isBlocked', () => {
  const p = findPath(small, { x: 1.5, y: 1.5 }, { x: 3.5, y: 3.5 });
  assert.deepEqual(p.at(-1), { x: 3.5, y: 3.5 });
  assert.ok(!p.some((c) => c.x === 1.5 && c.y === 1.5));
  assert.equal(findPath(small, { x: 1.5, y: 1.5 }, { x: 5.5, y: 3.5 }), null);
  const open = parseMap(['#####', '#S..#', '#####']);
  assert.equal(findPath(open, { x: 1.5, y: 1.5 }, { x: 3.5, y: 1.5 }, (x) => x === 2), null);
});

test('findPath from or to a body in a thin wall tile corner never crosses the wall', () => {
  const m = parseMap(['.....', '..#..', '..#..', '.....']); // wall end at (2,2), body below-left of it
  const body = { x: 2.03, y: 2.82 };
  const p = findPath(m, body, { x: 3.5, y: 1.5 });
  assert.deepEqual(p[0], { x: 1.5, y: 2.5 }); // its own side of the wall first
  assert.ok(p.every((c) => !isSolid(m, Math.floor(c.x), Math.floor(c.y))));
  assert.ok(findPath(m, { x: 0.5, y: 0.5 }, body)); // the body as a goal stays reachable
});

test('moveWithCollision stops and slides', () => {
  const m = parseMap(['#####', '#S..#', '#...#', '#####']);
  const r = 0.3;
  const a = moveWithCollision(m, { x: 1.5, y: 1.5 }, -1, 0, r);
  assert.ok(Math.abs(a.x - (0.7 + r)) < 1e-6 && a.y === 1.5); // wall face at 0.5 + T/2
  const b = moveWithCollision(m, { x: 1.5, y: 1.5 }, -1, 0.4, r);
  assert.ok(Math.abs(b.x - (0.7 + r)) < 1e-6 && Math.abs(b.y - 1.9) < 1e-9);
});

test('moveWithCollision slides off a wall corner instead of sticking', () => {
  const r = CONFIG.ENTITY_RADIUS, h = CONFIG.WALL_THICKNESS / 2;
  const m = parseMap(['.......', '...#...', '.......']); // a lone thin wall post at (3,1)
  let p = { x: 0.5, y: 1.5 + h + r - 0.05 }; // just clips the post's lower corner
  for (let i = 0; i < 120; i++) p = moveWithCollision(m, p, 0.05, 0, r);
  assert.ok(p.x > 4, `stuck at ${p.x.toFixed(2)},${p.y.toFixed(2)}`);
  let q = { x: 0.5, y: 1.5 }; // dead centre into the flat face: still stops
  for (let i = 0; i < 120; i++) q = moveWithCollision(m, q, 0.05, 0, r);
  assert.ok(q.x < 3 && Math.abs(q.y - 1.5) < 1e-6);
});

test('real map is valid and fully reachable', () => {
  const m = parseMap(MAP_ROWS);
  assert.equal(m.w, 48); assert.equal(m.h, 42);
  assert.equal(m.gens.length, 5);
  for (const a of m.gens) for (const b of m.gens) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 12, `${a.id}-${b.id}`);
  assert.ok(m.windows.length >= 9 && m.pallets.length >= 7);
  const fl = (x, y) => !isSolid(m, x, y) && !'WP'.includes(m.tiles[y][x]);
  for (const w of m.windows) {
    const x = Math.floor(w.x), y = Math.floor(w.y);
    const horiz = fl(x - 1, y) && fl(x + 1, y) && isSolid(m, x, y - 1) && isSolid(m, x, y + 1);
    const vert = fl(x, y - 1) && fl(x, y + 1) && isSolid(m, x - 1, y) && isSolid(m, x + 1, y);
    assert.ok(horiz || vert, w.key);
    const [a, b] = horiz ? [{ x: x - 0.5, y: y + 0.5 }, { x: x + 1.5, y: y + 0.5 }] : [{ x: x + 0.5, y: y - 0.5 }, { x: x + 0.5, y: y + 1.5 }];
    assert.ok(findPath(m, m.survivorSpawn, a) && findPath(m, m.survivorSpawn, b), `reach ${w.key}`);
  }
  for (const p of m.pallets) { // a 1-tile gap in a wall line, both sides reachable
    const x = Math.floor(p.x), y = Math.floor(p.y);
    const horiz = fl(x - 1, y) && fl(x + 1, y) && isSolid(m, x, y - 1) && isSolid(m, x, y + 1);
    const vert = fl(x, y - 1) && fl(x, y + 1) && isSolid(m, x - 1, y) && isSolid(m, x + 1, y);
    assert.ok(horiz || vert, `pallet ${p.key}`);
    const [a, b] = horiz ? [{ x: x - 0.5, y: y + 0.5 }, { x: x + 1.5, y: y + 0.5 }] : [{ x: x + 0.5, y: y - 0.5 }, { x: x + 0.5, y: y + 1.5 }];
    assert.ok(findPath(m, m.survivorSpawn, a) && findPath(m, m.survivorSpawn, b), `reach pallet ${p.key}`);
  }
  assert.ok(Math.hypot(m.survivorSpawn.x - m.hunterSpawn.x, m.survivorSpawn.y - m.hunterSpawn.y) >= 20);
  assert.equal(m.gates.length, 2);
  assert.ok(Math.hypot(m.gates[0].x - m.gates[1].x, m.gates[0].y - m.gates[1].y) >= 30);
  const [bot, top] = [m.gates.find((g) => g.y === 36.5), m.gates.find((g) => g.y === 5.5)]; // opposite corners: bottom-left, top-right
  assert.ok(bot && top && bot.x < 12 && top.x > 36, 'bottom-left and top-right');
  for (const g of m.gates) { // DBD: 3 wide in the arena's outer wall, a 3-deep corridor out to the exit line, the lever on the wall beside it
    const y0 = Math.floor(g.y), out = g === top ? -1 : 1;
    assert.equal(g.tiles.length, 3); assert.ok(g.tiles.every(([, y]) => y === y0), 'in the outer wall');
    for (const [x] of g.tiles) { for (const k of [1, 2, 3]) assert.equal(m.tiles[y0 + out * k][x], '.'); assert.equal(m.tiles[y0 + out * 4][x], '='); }
    assert.ok(g.lever.y === y0 - out + 0.5 && Math.abs(g.lever.x - g.x) <= 3.5 && !g.tiles.some(([x]) => x + 0.5 === g.lever.x), 'lever beside, not in front');
  }
  assert.ok(m.hatchSpots.length >= 8);
  for (const a of m.hatchSpots) for (const b of m.hatchSpots) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 10);
  const from = m.survivorSpawn;
  for (const g of m.gens) {
    const gx = Math.floor(g.x), gy = Math.floor(g.y);
    const ok = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) =>
      !isSolid(m, gx + dx, gy + dy) && findPath(m, from, { x: gx + dx + 0.5, y: gy + dy + 0.5 }));
    assert.ok(ok, g.id);
  }
  for (const p of [...m.gates.map((g) => g.lever), ...m.hatchSpots]) assert.ok(findPath(m, from, p));
  assert.ok(findPath(m, from, m.hunterSpawn));
  const o = parseMap(MAP_ROWS.map((r) => r.replaceAll('X', '.'))); // the corridors are reached through the open gates
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++)
    if (!isSolid(o, x, y)) assert.ok(x === 1 && y === 6 || findPath(o, from, { x: x + 0.5, y: y + 0.5 }), `${x},${y}`);
  for (const [x, y] of m.gates[0].tiles) assert.ok(isSolid(m, x, y), 'closed gate');
  assert.equal(CONFIG.ENTITY_RADIUS, 0.3);
});

test('real map is built from thin blocks (no 2x2 wall)', () => {
  const m = parseMap(MAP_ROWS);
  for (let y = 1; y < m.h - 2; y++) for (let x = 1; x < m.w - 2; x++)
    assert.ok(![[0, 0], [1, 0], [0, 1], [1, 1]].every(([dx, dy]) => m.tiles[y + dy][x + dx] === '#'), `2x2 wall at ${x},${y}`);
});

test('canWalk: open, wall, window, corner', () => {
  const m = parseMap(['#######', '#.....#', '#..#..#', '#..W..#', '#######']);
  assert.equal(canWalk(m, { x: 1.5, y: 1.5 }, { x: 5.5, y: 1.5 }, 0.3), true);
  assert.equal(canWalk(m, { x: 2.5, y: 2.5 }, { x: 4.5, y: 2.5 }, 0.3), false); // wall
  assert.equal(canWalk(m, { x: 2.5, y: 3.5 }, { x: 4.5, y: 3.5 }, 0.3), false); // window
  assert.equal(canWalk(m, { x: 2.5, y: 1.5 }, { x: 4.5, y: 2.7 }, 0.3), false); // clips a wall corner
});

test('chest tile is passable, see-through, and listed in reading order', () => {
  const m = parseMap(['#####', '#C.C#', '#####']);
  assert.deepEqual(m.chests, [{ id: 'c0', x: 1.5, y: 1.5 }, { id: 'c1', x: 3.5, y: 1.5 }]);
  assert.equal(isSolid(m, 1, 1), false);
});
test('real map chests: reachable, far from generators', () => {
  const m = parseMap(MAP_ROWS);
  assert.ok(m.chests.length >= 3 && m.chests.length <= 4);
  for (const c of m.chests) {
    assert.ok(findPath(m, m.survivorSpawn, c), c.id);
    for (const g of m.gens) assert.ok(Math.hypot(c.x - g.x, c.y - g.y) >= 6, `${c.id}-${g.id}`);
  }
});

test('thin walls: closer approach, sealed L corner, 1-tile pallet gap, sight through the empty corner', () => {
  const r = CONFIG.ENTITY_RADIUS, h = CONFIG.WALL_THICKNESS / 2;
  // a body presses to 0.5 + h + r from the wall-tile centre line (was 1.0 + r from it)
  const m = parseMap(['#####', '#S..#', '#...#', '#####']);
  let a = { x: 1.5, y: 1.5 };
  for (let i = 0; i < 200; i++) a = moveWithCollision(m, a, 0, 0.01, r);
  assert.ok(Math.abs(a.y - (3.5 - h - r)) < 0.011, String(a.y));
  assert.equal(solidRects(m, 1, 1).length, 0);
  // L corner (joint at tile (1,2)): a body pushed diagonally at the joint from either side cannot reach its centre
  const L = parseMap(['.....', '.#...', '.###.', '.....', '.....']);
  let near = Infinity; // closest approach to the joint over the whole push
  const push = (p, dx, dy) => { for (let i = 0; i < 100; i++) { p = moveWithCollision(L, p, dx * 0.05, dy * 0.05, r); near = Math.min(near, Math.hypot(p.x - 1.5, p.y - 2.5)); } return p; };
  push({ x: 0.4, y: 3.6 }, 1, -1); // from outside it may slide round the wall's far end, never through the joint
  assert.ok(near >= r + h * 0.9, String(near));
  const inn = push({ x: 2.6, y: 1.4 }, -1, 1);
  assert.ok(inn.x > 1.5 && inn.y < 2.5);
  const through = push({ x: 1.5, y: 0.4 }, 0, 1); // straight at the wall tile (1,1)
  assert.ok(through.y <= 1.5 - h - r + 1e-6);
  // pallet gap one tile wide: passable, closed by D
  const gap = parseMap(['.....', '.....', '##P##', '.....', '.....']);
  assert.ok(canWalk(gap, { x: 2.5, y: 1.5 }, { x: 2.5, y: 3.5 }, r));
  gap.tiles[2][2] = 'D';
  assert.ok(!canWalk(gap, { x: 2.5, y: 1.5 }, { x: 2.5, y: 3.5 }, r));
  // sight: the empty corner of a lone wall tile is open, the band is not
  const lone = parseMap(['...', '.#.', '...']);
  assert.ok(hasLineOfSight(lone, { x: 0.5, y: 1.1 }, { x: 2.5, y: 1.1 }));
  assert.ok(!hasLineOfSight(lone, { x: 0.5, y: 1.5 }, { x: 2.5, y: 1.5 }));
});

test('a generator blocks bodies but not sight', () => {
  const m = parseMap(['#####', '#.G.#', '#####']);
  assert.ok(hasLineOfSight(m, { x: 1.5, y: 1.5 }, { x: 3.5, y: 1.5 }));
  assert.ok(!canWalk(m, { x: 1.5, y: 1.5 }, { x: 3.5, y: 1.5 }, CONFIG.ENTITY_RADIUS));
});

test('findPath with cost: takes a longer detour when the window is dearer', () => {
  const ring = (n) => ['#####', '#.W.#', ...Array(n).fill('#.#.#'), '#...#', '#####'];
  const [a, b] = [{ x: 1.5, y: 1.5 }, { x: 3.5, y: 1.5 }];
  const has = (p) => p.some((q) => q.x === 2.5 && q.y === 1.5);
  for (const [n, viaW] of [[1, false], [9, true]]) {
    const m = parseMap(ring(n));
    assert.equal(has(findPath(m, a, b, () => false, hunterCost(m))), viaW, `detour rows ${n}`);
    assert.deepEqual(findPath(m, a, b, () => false, null), findPath(m, a, b)); // null cost = plain BFS
    assert.ok(has(findPath(m, a, b)), 'BFS goes through the window');
  }
});

test('lockers: solid for body, BFS and sight; door faces away from the walls', () => {
  const m = parseMap(['#####', '#LL.#', '#...#', '#####']);
  assert.deepEqual(m.lockers, [{ id: 'l0', x: 1.5, y: 1.5, face: { x: 1 / Math.hypot(1, 1), y: 1 / Math.hypot(1, 1) } }, { id: 'l1', x: 2.5, y: 1.5, face: { x: 0, y: 1 } }]);
  assert.equal(isSolid(m, 1, 1), true);
  assert.equal(hasLineOfSight(m, { x: 1.5, y: 2.5 }, { x: 3.5, y: 2.5 }), true);
  assert.equal(hasLineOfSight(m, { x: 0.9, y: 1.0 }, { x: 3.5, y: 1.0 }), false); // through the cabinets (a shallow one leaves the floor in front of it open)
});
test('real map: shack with 1-tile top entry and three lockers, corner one diagonal', () => {
  const m = parseMap(MAP_ROWS);
  assert.equal(MAP_ROWS[18].slice(20, 29), '###d#####');
  assert.deepEqual(m.lockers.filter((l) => l.x > 20 && l.x < 29 && l.y > 18 && l.y < 25).map((l) => [l.x, l.y, l.face.x.toFixed(2), l.face.y.toFixed(2)]),
    [[25.5, 19.5, '0.00', '1.00'], [26.5, 19.5, '0.00', '1.00'], [27.5, 19.5, '-0.71', '0.71']]);
  for (const l of m.lockers) assert.ok(findPath(m, m.survivorSpawn, { x: l.x + l.face.x, y: l.y + l.face.y }), l.id);
});

test('shack top doorway: clear width = pallet gap + DOORWAY_EXTRA, walkable and on the BFS (spec: playtest p.5)', async () => {
  const { MAP_ROWS } = await import('../src/map-data.js');
  const m = parseMap(MAP_ROWS), r = CONFIG.ENTITY_RADIUS, at = (x) => canWalk(m, { x, y: 18.5 }, { x, y: 18.5 }, r);
  const w = 1 + CONFIG.DOORWAY_EXTRA;
  assert.ok(at(23.5 - w / 2 + r + 0.02) && at(23.5 + w / 2 - r - 0.02));
  assert.ok(!at(23.5 - w / 2 + r - 0.03) && !at(23.5 + w / 2 - r + 0.03));
  assert.ok(canWalk(m, { x: 23.5, y: 17.5 }, { x: 23.5, y: 20.5 }, r));
  assert.equal(findPath(m, { x: 23.5, y: 17.5 }, { x: 23.5, y: 19.5 }).length, 2);
});

test("'e' is a short wall end: a WALL_STUB band off its '#' neighbour, floor otherwise (walkable, half-tile steps for structures)", async () => {
  const { solidRects } = await import('../src/map.js'), { CONFIG: C } = await import('../src/config.js');
  const m = parseMap(['#######', '#.e##.#', '#.....#', '#######']), h = C.WALL_THICKNESS / 2;
  assert.deepEqual(solidRects(m, 2, 1), [[3 - C.WALL_STUB, 1.5 - h, 3, 1.5 + h]]);
  assert.ok(solidRects(m, 3, 1).some(([x0]) => x0 === 3), "the '#' reaches its edge towards the end");
  assert.equal(isSolid(m, 2, 1), false);
});
