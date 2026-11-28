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
  g.hunter.stunUntil = Infinity; // parked unless a test wakes him
  return g;
};
const run = (g, input, secs) => { for (let i = 0; i < Math.round(secs / 0.05); i++) step(g, input, 0.05); };
const drop = (g) => { step(g, SPACE, 0.05); run(g, idle, CONFIG.PALLET_DROP_TIME); }; // press, then let the whole drop pass
const types = (g) => g.events.map((e) => e.type);

test('drop: tile becomes dropped, blocks bodies, still lets sight and BFS through', () => {
  const g = mk();
  drop(g);
  assert.equal(g.map.tiles[1][4], 'D');
  assert.ok(!types(g).includes('palletStun'));
  assert.equal(g.survivor.vault, null, 'drop does not also vault');
  assert.equal(canWalk(g.map, { x: 3.5, y: 1.5 }, { x: 5.5, y: 1.5 }, CONFIG.ENTITY_RADIUS), false);
  assert.ok(findPath(g.map, { x: 3.5, y: 1.5 }, { x: 5.5, y: 1.5 }));
});

test('hunter in the zone is stunned 2 s and loses a lunge; one farther away is not', () => {
  const g = mk();
  g.hunter.x = 4.9; g.hunter.lunge = { until: 99 };
  drop(g);
  assert.ok(types(g).includes('palletStun'));
  assert.equal(g.hunter.lunge, null);
  assert.ok(Math.abs(g.hunter.stunUntil - (0.05 + CONFIG.PALLET_DROP_TIME / 2 + CONFIG.PALLET_STUN_TIME)) < 1e-9);
  assert.ok(g.hunter.x > 4.5 + CONFIG.ENTITY_RADIUS, 'pushed off the tile');
  const far = mk(); far.hunter.x = 5.5; // 1.0 from the centre: outside the zone
  drop(far);
  assert.ok(!types(far).includes('palletStun'));
});

test('stunned hunter neither moves nor attacks, then resumes', () => {
  const g = mk();
  g.hunter.x = 5.2; g.survivor.x = 3.7;
  step(g, SPACE, 0.05); run(g, idle, CONFIG.PALLET_DROP_TIME / 2);
  const x = g.hunter.x;
  run(g, idle, 1.9);
  assert.equal(g.hunter.x, x); assert.equal(g.survivor.hits, 0);
  run(g, idle, 0.3);
  assert.ok(g.hunter.state !== 'patrol' || g.hunter.x !== x || g.hunter.breaking, 'acts again after the stun');
});

test('hunter breaks a dropped pallet in his way in 2.5 s, then the tile is free', () => {
  const g = mk();
  drop(g);
  g.survivor.x = 2.5; g.hunter.stunUntil = 0; g.events.length = 0;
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

test('survivor vaults a dropped pallet: fast 0.8 s with Shift held, else slow 1.4 s (a climb), never medium; fast is noisy', () => {
  assert.equal(CONFIG.PALLET_VAULT_TIME_FAST, 0.8); assert.equal(CONFIG.PALLET_VAULT_TIME_SLOW, 1.4); assert.equal(CONFIG.PALLET_BREAK_TIME, 2.34);
  const vaultAt = (vy, run = false) => { const g = mk(); drop(g); g.survivor.vy = 0; g.survivor.vx = vy; step(g, { ...SPACE, run }, 0.05); return g; };
  const fast = vaultAt(0, true); // Shift alone is enough, standing or at any angle
  assert.equal(fast.survivor.vault.kind, 'fast');
  assert.ok(Math.abs(fast.survivor.vault.until - fast.survivor.vault.sillAt - CONFIG.PALLET_VAULT_TIME_FAST) < 1e-9);
  assert.ok(fast.noises.some((n) => n.radius === Infinity));
  run(fast, idle, 1.6);
  assert.ok(fast.survivor.x >= 5.5, 'landed past the pallet (then coasts on the kept velocity)');
  const slow = vaultAt(CONFIG.SURVIVOR_SPEED); // full speed but no Shift: slow
  assert.equal(slow.survivor.vault.kind, 'slow');
  assert.ok(Math.abs(slow.survivor.vault.until - slow.survivor.vault.sillAt - CONFIG.PALLET_VAULT_TIME_SLOW) < 1e-9);
  assert.equal(slow.noises.filter((n) => n.radius === CONFIG.VAULT_NOISE_RADIUS).length, 0);
});

test('a body on the tile when it drops is pushed to its nearer side', () => {
  const g = mk(); g.survivor.x = 4.4;
  drop(g);
  assert.ok(g.survivor.x < 4 - CONFIG.ENTITY_RADIUS + 1e-9);
});

test('a hunter standing in the pallet tile is pushed back to his own side, away from the survivor', async () => {
  const { landPallet } = await import('../src/pallets.js');
  const { parseMap } = await import('../src/map.js');
  const map = parseMap(['#####', '#...#', '#.P.#', '#...#', '#####'].map((r, i) => i === 2 ? '##P##' : r));
  const s = { map, now: 0, events: [], survivor: { x: 2.5, y: 3.4 }, hunter: { x: 2.5, y: 2.5 } };
  landPallet(s, { x: 2.5, y: 2.5 });
  assert.ok(s.hunter.y < 2, `hunter pushed up, away from the survivor: ${s.hunter.y}`);
  assert.ok(s.hunter.stunUntil > 0);
});

test('drop takes time: tile stays P before half-way, D and stun right after; the drop is an action', () => {
  const g = mk(); g.hunter.x = 4.9;
  step(g, SPACE, 0.05);
  assert.ok(g.survivor.drop);
  run(g, idle, CONFIG.PALLET_DROP_TIME / 2 - 0.1);
  assert.equal(g.map.tiles[1][4], 'P');
  assert.ok(!types(g).includes('palletDrop') && !types(g).includes('palletStun'));
  run(g, idle, 0.1);
  assert.equal(g.map.tiles[1][4], 'D');
  assert.ok(types(g).includes('palletDrop') && types(g).includes('palletStun'));
  run(g, idle, CONFIG.PALLET_DROP_TIME);
  assert.equal(g.survivor.drop, null);
});

test('during the drop the survivor neither moves nor vaults; afterwards he can vault', () => {
  const g = mk(); const x = g.survivor.x;
  step(g, SPACE, 0.05);
  for (let i = 0; i < 8; i++) step(g, { ...idle, dx: 1, run: true, vault: true }, 0.05);
  assert.equal(g.survivor.x, x); assert.equal(g.survivor.vault, null);
  assert.equal(g.map.tiles[1][4], 'D', 'half-way passed: stays down');
  run(g, idle, 0.2);
  step(g, SPACE, 0.05);
  assert.ok(g.survivor.vault, 'free again');
});

test('linger: hunter walking into the zone within 0.3 s after landing is stunned once', () => {
  const g = mk(); g.hunter.x = 6.5;
  step(g, SPACE, 0.05); run(g, idle, CONFIG.PALLET_DROP_TIME / 2);
  assert.ok(!types(g).includes('palletStun'));
  g.hunter.x = 5.3; run(g, idle, 0.1);
  assert.equal(types(g).filter((t) => t === 'palletStun').length, 1);
  assert.ok(Number.isFinite(g.hunter.stunUntil));
  g.hunter.stunUntil = Infinity; g.hunter.x = 5.3; run(g, idle, 0.2);
  assert.equal(types(g).filter((t) => t === 'palletStun').length, 1, 'once per drop');
});
test('linger: entering after 0.3 s does not stun', () => {
  const g = mk(); g.hunter.x = 6.5;
  step(g, SPACE, 0.05); run(g, idle, CONFIG.PALLET_DROP_TIME / 2 + CONFIG.PALLET_LINGER + 0.05);
  g.hunter.x = 5.3; run(g, idle, 0.1);
  assert.ok(!types(g).includes('palletStun'));
  assert.equal(g.hunter.stunUntil, Infinity);
});
test('same side as the survivor: no stun at landing nor during the linger', () => {
  const g = mk(); g.hunter.x = 3.7; // survivor 3.5, both west of the pallet, hunter inside the zone
  step(g, SPACE, 0.05); run(g, idle, CONFIG.PALLET_DROP_TIME / 2 + 0.3);
  assert.ok(!types(g).includes('palletStun'));
  assert.equal(g.hunter.stunUntil, Infinity);
});

test('a lunge that enters the zone of a pallet landing this tick is stunned, it does not hit across it', () => {
  const g = mk();
  step(g, SPACE, 0.05); // drop starts; lands at start + PALLET_DROP_TIME / 2
  while (g.now + 0.05 < g.survivor.drop.start + CONFIG.PALLET_DROP_TIME / 2 - 1e-9) step(g, idle, 0.05);
  Object.assign(g.hunter, { x: 4.5 + CONFIG.PALLET_STUN_RADIUS + 0.02, stunUntil: -Infinity, state: 'chase', lastSeen: { x: 3.5, y: 1.5 }, lastSeenAt: g.now, face: { x: -1, y: 0 }, dir: { x: -1, y: 0 } });
  g.hunter.lunge = { until: g.now + CONFIG.LUNGE_TIME, accel: Infinity };
  g.events.length = 0;
  step(g, idle, 0.05); // the pallet lands with him just outside the zone, then his lunge carries him in
  step(g, idle, 0.05);
  assert.equal(g.map.tiles[1][4], 'D');
  assert.ok(!types(g).includes('hit') && types(g).includes('palletStun'), types(g).join(','));
});

test('breaking a pallet: PALLET_BREAK_KICKS kick sounds spread over the break, then the break', () => {
  const g = mk(); g.map.tiles[1][4] = 'D';
  Object.assign(g.hunter, { x: 5.5, stunUntil: -Infinity });
  g.hunter.breaking = { x: 4.5, y: 1.5, until: g.now + CONFIG.PALLET_BREAK_TIME };
  const at = [];
  for (let i = 0; i < 60 && g.map.tiles[1][4] === 'D'; i++) { g.events.length = 0; step(g, idle, 0.05); for (const t of types(g)) if (/^pallet(Kick|Break)$/.test(t)) at.push([t, g.now]); }
  const kicks = at.filter(([t]) => t === 'palletKick');
  assert.equal(kicks.length, CONFIG.PALLET_BREAK_KICKS, JSON.stringify(at));
  assert.equal(at.at(-1)[0], 'palletBreak');
  assert.ok(kicks[1][1] - kicks[0][1] >= CONFIG.PALLET_BREAK_TIME / CONFIG.PALLET_BREAK_KICKS - 0.06, JSON.stringify(at));
  assert.ok(g.breakFx && g.breakFx.x === 4.5, 'splinter burst');
});

// Палета падає позаду: running across the gap pulls the survivor over, the pallet lands behind him
const B = 4.5 + 0.5 + CONFIG.ENTITY_RADIUS + 0.01;
const runDrop = (g, vx, vy = 0) => { g.survivor.vx = vx; g.survivor.vy = vy; drop(g); };
test('behind: running at the pallet from A ends on B, D, side B, a chasing hunter on A is stunned', () => {
  const g = mk(); g.survivor.x = 4.5 - CONFIG.PALLET_REACH; g.hunter.x = 3.8; // parked: chasing right behind, inside the zone
  g.survivor.vx = CONFIG.SURVIVOR_SPEED; step(g, SPACE, 0.05);
  assert.equal(g.survivor.drop.side, 1);
  run(g, idle, CONFIG.PALLET_DROP_TIME);
  assert.ok(Math.abs(g.survivor.x - B) < 1e-9, `${g.survivor.x}`); assert.equal(g.survivor.y, 1.5);
  assert.equal(g.map.tiles[1][4], 'D');
  assert.ok(types(g).includes('palletStun') && Number.isFinite(g.hunter.stunUntil) && g.hunter.x < 4.5);
});
test('behind: a hunter ahead on B is not stunned and is pushed off the survivor, both on B', () => {
  const g = mk(); g.survivor.x = 3.6; g.hunter.x = 5.25;
  runDrop(g, CONFIG.SURVIVOR_SPEED);
  assert.ok(!types(g).includes('palletStun')); assert.equal(g.hunter.stunUntil, Infinity);
  assert.ok(g.survivor.x >= B - 1e-9 && g.hunter.x > g.survivor.x);
  assert.ok(Math.hypot(g.hunter.x - g.survivor.x, g.hunter.y - g.survivor.y) >= 2 * CONFIG.ENTITY_RADIUS);
});
test('behind: standing still on A stays on A, as before', () => {
  const g = mk(); runDrop(g, 0);
  assert.equal(g.survivor.x, 3.5); assert.equal(g.survivor.drop, null);
});
test('behind: moving along the wall line stays on the current side', () => {
  const g = mk(); runDrop(g, 0, CONFIG.SURVIVOR_SPEED);
  assert.equal(g.survivor.x, 3.5);
});
test('behind: already in the gap moving across ends on the side of motion', () => {
  const g = mk(); g.survivor.x = 4.4; runDrop(g, CONFIG.SURVIVOR_SPEED);
  assert.ok(Math.abs(g.survivor.x - B) < 1e-9, `${g.survivor.x}`);
  const w = mk(); w.survivor.x = 4.6; runDrop(w, -CONFIG.SURVIVOR_SPEED);
  assert.ok(Math.abs(w.survivor.x - (9 - B)) < 1e-9, `${w.survivor.x}`);
});
