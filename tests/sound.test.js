import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { MAP_ROWS } from '../src/map-data.js';
import { createGame, step, applyRunResult } from '../src/game.js';
import { createSound, beatInterval } from '../src/sound.js';

const mk = (d, events = []) => ({ now: 0, events, survivor: { x: 0, y: 0 }, hunter: { x: d, y: 0 } });
const rig = () => { const played = []; return { played, sound: createSound({ play: (n) => played.push(n) }) }; };

test('beatInterval: none beyond the terror radius, faster when closer', () => {
  assert.equal(beatInterval(16.1), null);
  assert.equal(beatInterval(16), 1.2); assert.equal(beatInterval(2), 0.4); assert.equal(beatInterval(0), 0.4);
  assert.ok(beatInterval(5) < beatInterval(12));
});

test('each vault kind, hunterVault and palletDrop play their own sound', () => {
  const { played, sound } = rig();
  sound.tick(mk(30, [{ type: 'vault', kind: 'fast' }, { type: 'vault', kind: 'medium' }, { type: 'vault', kind: 'slow' }, { type: 'hunterVault' }, { type: 'palletDrop' }]));
  assert.deepEqual(played, ['vaultFast', 'vaultMedium', 'vaultSlow', 'hunterVault', 'palletDrop']);
});

test('events map to sounds and are drained', () => {
  const { played, sound } = rig();
  const s = mk(30, ['hit', 'hitWindow', 'swing', 'stage', 'chest', 'heal', 'pickup', 'blind'].map((type) => ({ type })));
  s.events.splice(1, 0, { type: 'moan' });
  sound.tick(s);
  assert.deepEqual(played, ['hit', 'moan', 'hitWindow', 'swing', 'stage', 'chest', 'heal', 'pickup', 'blind']);
  assert.equal(s.events.length, 0);
});

test('heartbeat count follows distance', () => {
  for (const [d, want] of [[2, 10], [20, 0]]) {
    const { played, sound } = rig(); const s = mk(d);
    for (let t = 0; t < 4; t += 0.05) { s.now = t; sound.tick(s); }
    const n = played.filter((p) => p === 'heartbeat').length;
    assert.ok(Math.abs(n - want) <= 1, `d=${d}: ${n}`);
  }
});

test('muted plays nothing but still drains events', () => {
  const { played, sound } = rig(); const s = mk(2, [{ type: 'hit' }]);
  sound.setMuted(true); sound.tick(s);
  assert.equal(sound.muted(), true);
  assert.deepEqual(played, []); assert.equal(s.events.length, 0);
});

test('a new state object resets the heartbeat timer', () => {
  const { played, sound } = rig();
  const a = mk(2); a.now = 100; sound.tick(a);
  const b = mk(2); sound.tick(b);
  assert.equal(played.length, 2);
});

test('a stage fixed between frames still sounds', () => {
  const { played, sound } = rig();
  const map = parseMap(MAP_ROWS);
  const tasks = Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, buggy: `b${i}`, level: Math.floor(i / 3) + 1 }));
  const g = createGame({ map, tasks, questions: [], perks: ['debugger'], rng: () => 0.5 });
  applyRunResult(g, 'g0', { passed: 2, total: 2, firstFail: null, error: null, timeout: false });
  step(g, { dx: 0, dy: 0, run: false, vault: false, editorGenId: null }, 0.05);
  sound.tick(g);
  assert.ok(played.includes('stage'));
});

test('teamStage plays stage', () => {
  const { played, sound } = rig();
  sound.tick(mk(30, [{ type: 'teamStage', genId: 'g0' }]));
  assert.deepEqual(played, ['stage']);
});

test('no heartbeat while the hunter has not appeared yet', () => {
  const { played, sound } = rig(); const s = mk(2); s.hunterAt = 45;
  for (let t = 0; t < 4; t += 0.05) { s.now = t; sound.tick(s); }
  assert.equal(played.filter((p) => p === 'heartbeat').length, 0);
});

test('lockers: slow creak, fast slam, hushed silent; a hushed vault is silent too', () => {
  const played = [], sound = createSound({ play: (n) => played.push(n) });
  sound.tick(mk(30, [{ type: 'lockerIn', kind: 'slow' }, { type: 'lockerOut', kind: 'fast' }, { type: 'lockerIn', kind: 'quiet' }, { type: 'vault', kind: 'fast', quiet: true }]));
  assert.deepEqual(played, ['lockerSlow', 'lockerLoud']);
});

test('chase: a stinger when he starts chasing, then a pulse while he chases; nothing outside a chase', () => {
  const { played, sound } = rig(), s = mk(30);
  sound.tick(s); assert.equal(played.length, 0);
  s.hunter.state = 'chase';
  for (let i = 0; i < 20; i++) { s.now += 0.05; sound.tick(s); }
  assert.equal(played[0], 'chaseStart');
  assert.ok(played.filter((p) => p === 'chasePulse').length >= 2);
  s.hunter.state = 'patrol'; played.length = 0;
  for (let i = 0; i < 20; i++) { s.now += 0.05; sound.tick(s); }
  assert.equal(played.length, 0);
});

test('the open hatch hums within HATCH_HEAR_RADIUS, more often when closer', () => {
  const count = (d) => { const { played, sound } = rig(); const s = { ...mk(30), hatch: { x: d, y: 0, open: true } }; for (let t = 0; t < 10; t += 0.05) { s.now = t; sound.tick(s); } return played.filter((p) => p === 'hatchHum').length; };
  assert.equal(count(6.5), 0);
  assert.ok(count(1) > count(5) && count(5) > 0);
});

test('a gate: the siren and a rusty grinding as long as the leaves slide', async () => {
  const { played, sound } = rig();
  sound.tick(mk(30, [{ type: 'gateOpen' }, { type: 'gateSlide' }]));
  assert.deepEqual(played, ['siren', 'gateCreak']);
  const { SOUNDS } = await import('../src/synth.js'), { CONFIG } = await import('../src/config.js');
  assert.ok(Math.abs(Math.max(...SOUNDS.gateCreak.map(([, , , t, d]) => t + d)) - CONFIG.GATE_SLIDE_TIME) < 1e-9);
});

test('chase music fades only when the survivor got away, not when he just lost them', () => {
  const { played, sound } = rig(), s = mk(5);
  s.hunter.state = 'chase';
  for (let i = 0; i < 10; i++) { s.now += 0.05; sound.tick(s); }
  s.hunter.state = 'search'; played.length = 0; // lost sight (blinded, round a corner): you are still 5 tiles off
  for (let i = 0; i < 20; i++) { s.now += 0.05; sound.tick(s); }
  assert.ok(played.includes('chasePulse'), 'still chased');
  s.hunter.x = s.survivor.x + 12; played.length = 0; // got away
  for (let i = 0; i < 20; i++) { s.now += 0.05; sound.tick(s); }
  assert.ok(!played.includes('chasePulse'), 'faded');
});
