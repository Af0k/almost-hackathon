import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { MAP_ROWS } from '../src/map-data.js';
import { CONFIG } from '../src/config.js';
import { isSolid } from '../src/map.js';
import { createGame, step, canRun, applyRunResult, emitNoise, answerQuiz, breakGenerator, pickTask, visibleResult } from '../src/game.js';

const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const map = parseMap(MAP_ROWS);
const tasks = Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, buggy: `b${i}`, level: Math.floor(i / 3) + 1 }));
const mk = (o = {}) => createGame({ map, tasks, questions: [], perk: 'debugger', rng: mulberry32(1), ...o });
const ok = { passed: 2, total: 2, firstFail: null, error: null, timeout: false };
const bad = { passed: 1, total: 2, firstFail: { input: 1 }, error: null, timeout: false };
const idle = { dx: 0, dy: 0, walk: false, vault: false, editorGenId: null };

test('start: every gen at stage 0 with a level-1 task', () => {
  const g = mk();
  assert.ok(g.gens.every((x) => x.stage === 0 && x.task.level === 1 && !x.regressing && x.code === x.task.buggy));
});

test('success fixes silently; third opens exit; standing on E wins', () => {
  const g = mk();
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) applyRunResult(g, g.gens[i].id, ok);
  assert.equal(g.noises.length, 0);
  assert.equal(g.exitOpen, true);
  g.survivor.x = map.exit.x; g.survivor.y = map.exit.y;
  step(g, idle, 0.05);
  assert.equal(g.status, 'won');
});

test('fail: noise, lock 3 s, dedup 1 s', () => {
  const g = mk();
  applyRunResult(g, 'g0', bad);
  assert.equal(g.noises.length, 1);
  assert.equal(canRun(g, 'g0'), false);
  g.now = 2.9; assert.equal(canRun(g, 'g0'), false);
  g.now = 3; assert.equal(canRun(g, 'g0'), true);
  const h = mk();
  applyRunResult(h, 'g0', bad); h.now = 0.5; applyRunResult(h, 'g1', bad);
  assert.equal(h.noises.length, 1);
});

test('timeout and error are failures', () => {
  for (const r of [{ ...ok, timeout: true }, { ...ok, error: 'x' }]) {
    const g = mk(); applyRunResult(g, 'g0', r);
    assert.equal(g.gens[0].fixed, false); assert.equal(g.noises.length, 1);
  }
});

test('quietKeys: first fail up to 8, second up to 3', () => {
  let max1 = 0, max2 = 0;
  for (let s = 0; s < 1000; s++) {
    const g = mk({ perk: 'quietKeys', rng: mulberry32(s) });
    applyRunResult(g, 'g0', bad);
    max1 = Math.max(max1, Math.hypot(g.noises[0].x - g.survivor.x, g.noises[0].y - g.survivor.y));
    g.now = 10; applyRunResult(g, 'g0', bad);
    const n = g.noises[1];
    max2 = Math.max(max2, Math.hypot(n.x - g.survivor.x, n.y - g.survivor.y));
  }
  assert.ok(max1 <= 8 && max1 > 3, `max1 ${max1}`);
  assert.ok(max2 <= 3 && max2 > 2, `max2 ${max2}`);
});

const noHunter = (g) => { g.hunter.recoverUntil = Infinity; };
test('three successes: stage 1 → 2 → 3, levels 2 and 3, fixed only at 3', () => {
  const g = mk(); const gen = g.gens[0];
  applyRunResult(g, 'g0', ok); assert.equal(gen.stage, 1); assert.equal(gen.task.level, 2); assert.equal(gen.fixed, false);
  assert.equal(gen.code, gen.task.buggy);
  applyRunResult(g, 'g0', ok); assert.equal(gen.task.level, 3);
  applyRunResult(g, 'g0', ok); assert.equal(gen.stage, 3); assert.equal(gen.fixed, true);
  assert.equal(g.noises.length, 0);
});
test('break: only stage 1–2, starts regress, loses a stage every 20 s down to 0', () => {
  const g = mk(); noHunter(g); const gen = g.gens[0];
  breakGenerator(g, 'g0'); assert.equal(gen.regressing, false);
  applyRunResult(g, 'g0', ok); applyRunResult(g, 'g0', ok);
  breakGenerator(g, 'g0'); assert.equal(gen.regressing, true); assert.equal(gen.breaks, 1); assert.equal(gen.stage, 2);
  breakGenerator(g, 'g0'); assert.equal(gen.breaks, 1);
  const t = gen.task;
  for (let i = 0; i < 390; i++) step(g, idle, 0.05);
  assert.equal(gen.stage, 2);
  for (let i = 0; i < 20; i++) step(g, idle, 0.05);
  assert.equal(gen.stage, 1); assert.notEqual(gen.task, t); assert.equal(gen.task.level, 2); assert.equal(gen.code, gen.task.buggy);
  for (let i = 0; i < 400; i++) step(g, idle, 0.05);
  assert.equal(gen.stage, 0); assert.equal(gen.regressing, false); assert.equal(gen.task.level, 1);
});
test('opening the editor stops regress and keeps the code', () => {
  const g = mk(); noHunter(g); const gen = g.gens[0];
  applyRunResult(g, 'g0', ok); breakGenerator(g, 'g0'); gen.code = 'edited';
  step(g, { ...idle, editorGenId: 'g0' }, 0.05);
  assert.equal(gen.regressing, false);
  for (let i = 0; i < 500; i++) step(g, idle, 0.05);
  assert.equal(gen.stage, 1); assert.equal(gen.code, 'edited');
});
test('fixed gen, open exit and a 3rd hit are never broken', () => {
  const g = mk();
  for (let k = 0; k < 3; k++) applyRunResult(g, 'g0', ok);
  breakGenerator(g, 'g0'); assert.equal(g.gens[0].breaks, 0); assert.equal(g.gens[0].fixed, true);
  const h = mk(); applyRunResult(h, 'g0', ok); h.exitOpen = true;
  breakGenerator(h, 'g0'); assert.equal(h.gens[0].breaks, 0);
  const m = mk(); applyRunResult(m, 'g0', ok); const gen = m.gens[0];
  for (let i = 0; i < 3; i++) { breakGenerator(m, 'g0'); gen.regressing = false; }
  assert.equal(gen.breaks, 2);
});
test('pickTask: empty level falls back to any task, single task never crashes', () => {
  const g = mk({ tasks: tasks.filter((t) => t.level === 1) });
  assert.ok(pickTask(g, 3));
  const one = mk({ tasks: tasks.slice(0, 1) });
  assert.equal(pickTask(one, 2, tasks[0].id).id, tasks[0].id);
});

test('pickTask repeats when pool exhausted', () => {
  const g = mk({ tasks: tasks.slice(0, 2) });
  assert.ok(pickTask(g, 1));
  assert.ok(g.gens.every((x) => x.task));
});

test('two hits -> lost', () => {
  const g = mk();
  const h = g.hunter;
  // place hunter next to survivor, facing, then step until two hits land
  h.x = g.survivor.x + 0.5; h.y = g.survivor.y; h.dir = { x: -1, y: 0 };
  for (let i = 0; i < 400 && g.status === 'playing'; i++) step(g, idle, 0.05);
  assert.equal(g.status, "lost"); assert.equal(g.survivor.hits, 2);
});

test('visibleResult hides firstFail without debugger', () => {
  assert.equal('firstFail' in visibleResult(mk({ perk: 'quietKeys' }), bad), false);
  assert.deepEqual(visibleResult(mk(), bad).firstFail, { input: 1 });
});

test('running emits noise once per second', () => {
  const g = mk({ rng: () => 0.5 });
  g.hunter.x = 45.5; g.hunter.y = 16.5; // far away
  for (let i = 0; i < 40; i++) step(g, { ...idle, dx: 0, dy: 1 }, 0.05);
  assert.ok(g.noises.length >= 1 && g.noises.length <= 3);
  assert.equal(g.noises[0].radius, CONFIG.RUN_NOISE_RADIUS);
});

test('quiz: starts only with editor open, timeout counts as wrong', () => {
  const q = [{ id: 'q', code: '', prompt: '', options: [], answer: 0 }];
  const g = mk({ questions: q, rng: () => 0 });
  step(g, idle, 0.05); assert.equal(g.quiz, null);
  step(g, { ...idle, editorGenId: 'g0' }, 0.05);
  assert.ok(g.quiz);
  g.now = g.quiz.until; step(g, { ...idle, editorGenId: 'g0' }, 0.05);
  assert.equal(g.noises.length >= 1, true);
  const h = mk({ questions: q }); h.quiz = { question: q[0], until: 99 };
  answerQuiz(h, true); assert.equal(h.quiz, null); assert.equal(h.noises.length, 0);
});

test('running noise never suppresses a failed-run noise', () => {
  const g = mk();
  emitNoise(g, g.survivor, 2, CONFIG.RUN_NOISE_RADIUS);
  g.now = 0.3; applyRunResult(g, 'g0', bad);
  assert.equal(g.noises.length, 2);
  assert.equal(g.noises[1].radius, Infinity);
});

test('noise never lands in a wall', () => {
  for (let seed = 0; seed < 300; seed++) {
    const g = mk({ perk: 'quietKeys', rng: mulberry32(seed) });
    applyRunResult(g, 'g0', bad);
    const n = g.noises[0];
    assert.ok(!isSolid(map, Math.floor(n.x), Math.floor(n.y)), `${seed}: ${n.x},${n.y}`);
  }
});

test('pickTask never repeats the excluded task when another exists', () => {
  const g = mk({ tasks: tasks.slice(0, 2) });
  for (let i = 0; i < 50; i++) assert.notEqual(pickTask(g, 1, 't0').id, 't0');
  const one = mk({ tasks: tasks.slice(0, 1) });
  assert.equal(pickTask(one, 1, 't0').id, 't0');
});

test('breakGenerator gives a different task', () => {
  for (let seed = 0; seed < 50; seed++) {
    const g = mk({ rng: mulberry32(seed) });
    applyRunResult(g, 'g0', ok); g.hunter.recoverUntil = Infinity;
    breakGenerator(g, 'g0');
    const old = g.gens[0].task.id;
    for (let i = 0; i < 405; i++) step(g, idle, 0.05);
    assert.notEqual(g.gens[0].task.id, old);
  }
});

const vaultMap = parseMap(['#######', '#S...G#', '###W###', '#H...E#', '#######']);
const vaultGame = () => {
  const g = mk({ map: vaultMap, rng: () => 0.5 });
  g.survivor.x = 3.5; g.survivor.y = 1.7;
  g.hunter.x = 5.5; g.hunter.y = 3.5; // far enough and out of sight of the window row
  return g;
};
const vaultNoises = (g) => g.noises.filter((n) => n.radius === CONFIG.VAULT_NOISE_RADIUS);

test('fast and medium vaults make a radius-12 noise, slow is silent, running noise does not mute it', () => {
  const fast = vaultGame();
  step(fast, { ...idle, dx: 0, dy: 1, vault: true }, 0.05);
  assert.equal(fast.survivor.vault.kind, 'fast');
  assert.equal(vaultNoises(fast).length, 1);
  step(fast, idle, 0.05);
  assert.equal(vaultNoises(fast).length, 1);
  const med = vaultGame();
  step(med, { ...idle, dx: 1, dy: 1, vault: true }, 0.05);
  assert.equal(med.survivor.vault.kind, 'medium');
  assert.equal(vaultNoises(med).length, 1);
  const slow = vaultGame();
  step(slow, { ...idle, dx: 0, dy: 1, walk: true, vault: true }, 0.05);
  assert.equal(slow.survivor.vault.kind, 'slow');
  assert.equal(vaultNoises(slow).length, 0);
  const run = vaultGame();
  run.survivor.x = 1.5; run.survivor.y = 1.5;
  for (let i = 0; i < 6; i++) step(run, { ...idle, dx: 1, dy: 0 }, 0.05);
  assert.ok(run.noises.some((n) => n.radius === CONFIG.RUN_NOISE_RADIUS));
  run.survivor.x = 3.5; run.survivor.y = 1.7;
  step(run, { ...idle, dx: 0, dy: 1, vault: true }, 0.05);
  assert.equal(vaultNoises(run).length, 1);
});

test('hunter lunging at a mid-vault survivor hits', () => {
  const g = mk({ map: vaultMap, rng: () => 0.5 });
  g.survivor.x = 3.5; g.survivor.y = 1.7;
  g.hunter.x = 3.5; g.hunter.y = 3.5; g.hunter.dir = { x: 0, y: -1 }; g.hunter.recoverUntil = 0.8; // idle (recovering) until the survivor is mid-window
  step(g, { ...idle, vault: true }, 0.05); // slow vault, 1.5 s
  while (g.now < 0.75) step(g, idle, 0.05);
  assert.equal(g.survivor.hits, 0);
  assert.equal(Math.floor(g.survivor.y), 2); // on the window tile
  for (let i = 0; i < 10 && !g.survivor.hits; i++) step(g, idle, 0.05);
  assert.equal(g.survivor.hits, 1);
  assert.ok(g.survivor.vault, 'hit landed while still vaulting');
});

const events = (g, type) => g.events.filter((e) => e.type === type);
const park = (g) => { g.hunter.recoverUntil = Infinity; return g; };

test('injured survivor drops blood every second, drops fade after 20 s', () => {
  const g = park(mk()); g.survivor.hits = 1;
  for (let i = 0; i < 100; i++) step(g, idle, 0.05);
  assert.ok(g.blood.length >= 5 && g.blood.length <= 6, `${g.blood.length}`);
  for (let i = 0; i < 600; i++) step(g, idle, 0.05);
  assert.ok(g.blood.every((b) => b.t > g.now - CONFIG.BLOOD_FADE)); assert.ok(g.blood.length <= 21);
});

test('healthy survivor leaves no blood and never moans', () => {
  const g = park(mk());
  for (let i = 0; i < 200; i++) step(g, idle, 0.05);
  assert.equal(g.blood.length, 0); assert.equal(events(g, 'moan').length, 0);
});

test('moan every 3-5 s with a radius-6 noise; ironWill moans quietly without noise', () => {
  const g = park(mk({ rng: () => 0.5 })); g.survivor.hits = 1;
  for (let i = 0; i < 250; i++) step(g, idle, 0.05);
  assert.equal(events(g, 'moan').length, 3);
  assert.equal(g.noises.filter((n) => n.radius === CONFIG.MOAN_NOISE_RADIUS).length, 3);
  const q = park(mk({ rng: () => 0.5, perk: 'ironWill' })); q.survivor.hits = 1;
  for (let i = 0; i < 250; i++) step(q, idle, 0.05);
  const m = events(q, 'moan');
  assert.equal(m.length, 3); assert.ok(m.every((e) => e.quiet === true));
  assert.equal(q.noises.filter((n) => n.radius === CONFIG.MOAN_NOISE_RADIUS).length, 0);
});

test('a hit pushes a hit event and sets lastHitAt', () => {
  const g = mk(); const h = g.hunter;
  h.x = g.survivor.x + 0.5; h.y = g.survivor.y; h.dir = { x: -1, y: 0 };
  for (let i = 0; i < 400 && !events(g, 'hit').length; i++) step(g, idle, 0.05);
  assert.equal(events(g, 'hit').length, 1);
  assert.ok(g.survivor.lastHitAt > 0 && g.survivor.lastHitAt <= g.now);
});
