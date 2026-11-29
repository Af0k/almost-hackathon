import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { createGame } from '../src/game.js';
import { hints } from '../src/hints.js';

const tasks = [{ id: 't', buggy: 'b', level: 1 }];
const mk = (rows, o = {}) => createGame({ map: parseMap(rows), tasks, ...o });
const V = ['#####', '#S.H#', '##W##', '#...#', '#####'];
const has = (s, re) => hints(s).some((h) => re.test(h));

test('window: running at it is fast, standing is slow, locked gives nothing', () => {
  const s = mk(V);
  Object.assign(s.survivor, { x: 2.5, y: 1.6, vx: 0, vy: 3.8, runup: 9 });
  assert.ok(has(s, /швидкий перелаз/));
  Object.assign(s.survivor, { vx: 0, vy: 0 });
  assert.ok(has(s, /повільний перелаз/));
  const ts = []; ts.lockUntil = 99; s.windows.set(s.map.windows[0].key, ts);
  assert.ok(!has(s, /перелаз/));
});

test('standing pallet wins over a window', () => {
  const s = mk(['#####', '#S.H#', '##W##', '#.P.#', '#####']);
  Object.assign(s.survivor, { x: 2.5, y: 2.9 });
  assert.deepEqual(hints(s), ['Пробіл — скинути палету']);
});

test('chest, ground item, heal, flashlight, nothing', () => {
  const s = mk(['######', '#S.CH#', '######']);
  assert.deepEqual(hints(s), []);
  Object.assign(s.survivor, { x: 3.2, y: 1.5 });
  assert.ok(has(s, /відкрити сундук/));
  s.ground.push({ kind: 'medkit', x: 3.2, y: 1.5 });
  assert.ok(has(s, /E — підняти/) && !has(s, /сундук/));
  s.ground.length = 0;
  s.survivor.hits = 1;
  assert.ok(!has(s, /H —/));
  s.survivor.item = { kind: 'medkit', charges: 1 };
  assert.ok(has(s, /ПКМ . H — лікуватися/));
  s.survivor.item = { kind: 'flashlight', charges: 2 };
  assert.ok(has(s, /ПКМ . F — ліхтар/) && !has(s, /H —/));
});

test('no pallet or vault hint while the pallet is falling', () => {
  const s = mk(['#####', '#S.H#', '##W##', '#.P.#', '#####']);
  Object.assign(s.survivor, { x: 2.5, y: 2.9, drop: { x: 2.5, y: 3.5, start: 0, until: 0.5, fell: false } });
  assert.deepEqual(hints(s), []);
});

test('window hint shows from a corner of the vault zone', () => {
  const s = mk(V);
  Object.assign(s.survivor, { x: 3.4, y: 1.3, vx: 0, vy: 0 });
  assert.ok(has(s, /повільний перелаз/));
});

test('generator: E to repair when near an unfixed one, nothing when far or fixed', () => {
  const s = mk(['#######', '#S.G.H#', '#######']);
  Object.assign(s.survivor, { x: 2.5, y: 1.5 });
  assert.ok(has(s, /^E — лагодити генератор$/), hints(s).join('|'));
  s.survivor.x = 1.2;
  assert.ok(!has(s, /генератор/));
  s.survivor.x = 2.5; s.gens[0].fixed = true;
  assert.ok(!has(s, /генератор/));
});
