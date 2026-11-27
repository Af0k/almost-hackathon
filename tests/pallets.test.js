import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap, findPath, canWalk } from '../src/map.js';
import { CONFIG } from '../src/config.js';
import { createGame, step } from '../src/game.js';

const idle = { dx: 0, dy: 0, run: false, vault: false, editorGenId: null };
const SPACE = { ...idle, vault: true };
const mk = () => {
  const g = createGame({ map: parseMap(['#########', '#S..P..H#', '#########']), tasks: [], rng: () => 0.5 });
  g.survivor.x = 3.5; g.survivor.y = 1.5;
  g.hunter.x = 7.5; g.hunter.y = 1.5; g.hunter.dir = { x: -1, y: 0 };
  g.hunter.recoverUntil = Infinity; // parked unless a test wakes him
  return g;
};
const run = (g, input, secs) => { for (let i = 0; i < Math.round(secs / 0.05); i++) step(g, input, 0.05); };
const types = (g) => g.events.map((e) => e.type);

test('drop: tile becomes dropped, blocks bodies, still lets sight and BFS through', () => {
  const g = mk();
  step(g, SPACE, 0.05);
  assert.equal(g.map.tiles[1][4], 'D');
  assert.ok(types(g).includes('palletDrop'));
  assert.ok(!types(g).includes('palletStun'));
  assert.equal(g.survivor.vault, null, 'drop does not also vault');
  assert.equal(canWalk(g.map, { x: 3.5, y: 1.5 }, { x: 5.5, y: 1.5 }, CONFIG.ENTITY_RADIUS), false);
  assert.ok(findPath(g.map, { x: 3.5, y: 1.5 }, { x: 5.5, y: 1.5 }));
});

test('hunter in the zone is stunned 2 s and loses a lunge; one farther away is not', () => {
  const g = mk();
  g.hunter.x = 4.9; g.hunter.lunge = { until: 99 };
  step(g, SPACE, 0.05);
  assert.ok(types(g).includes('palletStun'));
  assert.equal(g.hunter.lunge, null);
  assert.ok(Math.abs(g.hunter.stunUntil - (g.now + CONFIG.PALLET_STUN_TIME)) < 1e-9);
  assert.ok(g.hunter.x > 4.5 + CONFIG.ENTITY_RADIUS, 'pushed off the tile');
  const far = mk(); far.hunter.x = 5.5; // 1.0 from the centre: outside the zone
  step(far, SPACE, 0.05);
  assert.ok(!types(far).includes('palletStun'));
});

test('stunned hunter neither moves nor attacks, then resumes', () => {
  const g = mk();
  g.hunter.x = 5.2; g.hunter.recoverUntil = 0; g.survivor.x = 3.7;
  step(g, SPACE, 0.05);
  const x = g.hunter.x;
  run(g, idle, 1.9);
  assert.equal(g.hunter.x, x); assert.equal(g.survivor.hits, 0);
  run(g, idle, 0.3);
  assert.ok(g.hunter.state !== 'patrol' || g.hunter.x !== x || g.hunter.breaking, 'acts again after the stun');
});

test('hunter breaks a dropped pallet in his way in 2.5 s, then the tile is free', () => {
  const g = mk();
  step(g, SPACE, 0.05);
  g.survivor.x = 2.5; g.hunter.recoverUntil = 0; g.events.length = 0;
  run(g, idle, 2.3);
  assert.equal(g.map.tiles[1][4], 'D', 'still standing after 2.3 s');
  assert.ok(g.hunter.x > 4.8, 'never walked through it');
  run(g, idle, 1.0);
  assert.equal(g.map.tiles[1][4], '.');
  assert.ok(types(g).includes('palletBreak'));
  run(g, idle, 3);
  assert.ok(g.survivor.hits >= 1, 'now he reaches the survivor');
  const again = mk(); again.map.tiles[1][4] = '.';
  step(again, SPACE, 0.05);
  assert.ok(!types(again).includes('palletDrop'), 'single use');
});

test('survivor vaults a dropped pallet: fast 0.5 s at speed and aligned, else slow 1.5 s, never medium; fast is noisy', () => {
  const vaultAt = (vy) => { const g = mk(); step(g, SPACE, 0.05); g.survivor.vy = 0; g.survivor.vx = vy; step(g, SPACE, 0.05); return g; };
  const fast = vaultAt(4);
  assert.equal(fast.survivor.vault.kind, 'fast');
  assert.ok(Math.abs(fast.survivor.vault.until - fast.survivor.vault.start - CONFIG.VAULT_TIME_FAST) < 1e-9);
  assert.ok(fast.noises.some((n) => n.radius === CONFIG.VAULT_NOISE_RADIUS));
  run(fast, idle, 1);
  assert.ok(fast.survivor.x >= 5.5, 'landed past the pallet (then coasts on the kept velocity)');
  const slow = vaultAt(3.5);
  assert.equal(slow.survivor.vault.kind, 'slow');
  assert.ok(Math.abs(slow.survivor.vault.until - slow.survivor.vault.start - CONFIG.VAULT_TIME_SLOW) < 1e-9);
  assert.equal(slow.noises.filter((n) => n.radius === CONFIG.VAULT_NOISE_RADIUS).length, 0);
});

test('a body on the tile when it drops is pushed to its nearer side', () => {
  const g = mk(); g.survivor.x = 4.4;
  step(g, SPACE, 0.05);
  assert.ok(g.survivor.x < 4 - CONFIG.ENTITY_RADIUS + 1e-9);
});

test('a hunter standing in the pallet tile is pushed back to his own side, away from the survivor', async () => {
  const { dropPallet } = await import('../src/pallets.js');
  const { parseMap } = await import('../src/map.js');
  const map = parseMap(['#####', '#...#', '#.P.#', '#...#', '#####'].map((r, i) => i === 2 ? '##P##' : r));
  const s = { map, now: 0, events: [], survivor: { x: 2.5, y: 3.4 }, hunter: { x: 2.5, y: 2.5 } };
  assert.ok(dropPallet(s));
  assert.ok(s.hunter.y < 2, `hunter pushed up, away from the survivor: ${s.hunter.y}`);
  assert.ok(s.hunter.stunUntil > 0);
});
