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
const mk = (o = {}) => createGame({ map, tasks, questions: [], perks: ['debugger'], rng: mulberry32(1), ...o });
const ok = { passed: 2, total: 2, firstFail: null, error: null, timeout: false };
const bad = { passed: 1, total: 2, firstFail: { input: 1 }, error: null, timeout: false };
const idle = { dx: 0, dy: 0, run: false, vault: false, editorGenId: null };

test('start: every gen at stage 0 with a level-1 task', () => {
  const g = mk();
  assert.ok(g.gens.every((x) => x.stage === 0 && x.task.level === 1 && !x.regressing && x.code === x.task.buggy));
});

test('success is silent, only a finished generator is seen by the hunter; third powers the gates', () => {
  const g = mk();
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) applyRunResult(g, g.gens[i].id, ok);
  assert.ok(g.noises.length >= 1 && g.noises.every((n) => n.radius === Infinity && g.gens.some((x) => x.fixed && x.x === n.x && x.y === n.y)));
  assert.equal(g.powered, true);
  assert.ok(g.events.some((e) => e.type === 'powered'));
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

test('Технік: failed run makes no noise and locks 4.5 s; without it 3 s and noise', () => {
  const g = mk({ perks: ['technician'] }); applyRunResult(g, 'g0', bad);
  assert.equal(g.noises.length, 0); assert.equal(g.gens[0].runLockedUntil, CONFIG.RUN_LOCK_TECH);
  g.now = 4; assert.equal(canRun(g, 'g0'), false); g.now = 4.6; assert.equal(canRun(g, 'g0'), true);
  const p = mk({ perks: [] }); applyRunResult(p, 'g0', bad);
  assert.equal(p.noises.length, 1); assert.equal(p.gens[0].runLockedUntil, CONFIG.RUN_LOCK);
});

const noHunter = (g) => { g.hunter.stunUntil = Infinity; };
test('three successes: stage 1 → 2 → 3, levels 2 and 3, fixed only at 3', () => {
  const g = mk(); const gen = g.gens[0];
  applyRunResult(g, 'g0', ok); assert.equal(gen.stage, 1); assert.equal(gen.task.level, 2); assert.equal(gen.fixed, false);
  assert.equal(gen.code, gen.task.buggy);
  applyRunResult(g, 'g0', ok); assert.equal(gen.task.level, 3);
  applyRunResult(g, 'g0', ok); assert.equal(gen.stage, 3); assert.equal(gen.fixed, true);
  assert.equal(g.noises.length, 1); // only the finished generator (seen across the map)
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
  const h = mk(); applyRunResult(h, 'g0', ok); h.powered = true;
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
  h.x = g.survivor.x + 0.5; h.y = g.survivor.y; h.dir = h.face = { x: -1, y: 0 };
  for (let i = 0; i < 400 && g.status === 'playing'; i++) step(g, idle, 0.05);
  assert.equal(g.status, "lost"); assert.equal(g.survivor.hits, 2);
});

test('visibleResult hides firstFail without debugger', () => {
  assert.equal('firstFail' in visibleResult(mk({ perks: [] }), bad), false);
  assert.deepEqual(visibleResult(mk(), bad).firstFail, { input: 1 });
});

test('running emits noise once per second', () => {
  const g = mk({ rng: () => 0.5 });
  g.hunter.x = 45.5; g.hunter.y = 16.5; // far away
  for (let i = 0; i < 40; i++) step(g, { ...idle, dx: 0, dy: 1, run: true }, 0.05);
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
  answerQuiz(h, true); assert.equal(h.quiz, null); assert.equal(h.noises.length, 0); assert.ok(h.events.some((e) => e.type === 'quizOk'));
  assert.equal(h.events.filter((e) => e.type === 'failBang').length, 0);
  h.quiz = { question: q[0], until: 99 }; answerQuiz(h, false);
  assert.equal(h.events.filter((e) => e.type === 'failBang').length, 1, 'the player hears the failure too');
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
    const g = mk({ rng: mulberry32(seed) });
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
    applyRunResult(g, 'g0', ok); g.hunter.stunUntil = Infinity;
    breakGenerator(g, 'g0');
    const old = g.gens[0].task.id;
    for (let i = 0; i < 405; i++) step(g, idle, 0.05);
    assert.notEqual(g.gens[0].task.id, old);
  }
});

const vaultMap = parseMap(['#######', '#S...G#', '###W###', '#H...E#', '#######']);
const vaultGame = () => {
  const g = mk({ map: vaultMap, rng: () => 0.5 });
  g.survivor.x = 3.5; g.survivor.y = 1.7; g.survivor.runup = 9; // a long run-up: these tests are about what a vault kind does
  g.hunter.x = 5.5; g.hunter.y = 3.5; // far enough and out of sight of the window row
  return g;
};
const vaultNoises = (g) => g.noises.filter((n) => n.radius === CONFIG.VAULT_NOISE_RADIUS);

test('medium vault makes a radius-12 noise, slow is silent, running noise does not mute it', () => {
  const fast = vaultGame(); fast.survivor.vy = CONFIG.SURVIVOR_SPEED;
  step(fast, { ...idle, dx: 0, dy: 1, vault: true }, 0.05);
  assert.equal(fast.survivor.vault.kind, 'fast');
  assert.equal(vaultNoises(fast).length, 0, 'fast is not the radius-12 noise');
  const med = vaultGame(); med.survivor.vy = 0.875 * CONFIG.SURVIVOR_SPEED;
  step(med, { ...idle, dx: 0, dy: 1, vault: true }, 0.05);
  assert.equal(med.survivor.vault.kind, 'medium');
  assert.equal(vaultNoises(med).length, 1);
  const slow = vaultGame();
  step(slow, { ...idle, vault: true }, 0.05);
  assert.equal(slow.survivor.vault.kind, 'slow');
  assert.equal(vaultNoises(slow).length, 0);
  const run = vaultGame();
  run.survivor.x = 1.5; run.survivor.y = 1.5;
  for (let i = 0; i < 6; i++) step(run, { ...idle, dx: 1, dy: 0, run: true }, 0.05);
  assert.ok(run.noises.some((n) => n.radius === CONFIG.RUN_NOISE_RADIUS));
  run.survivor.x = 3.5; run.survivor.y = 1.7; run.survivor.runup = 9; run.survivor.vx = 0; run.survivor.vy = CONFIG.SURVIVOR_SPEED;
  step(run, { ...idle, dx: 0, dy: 1, vault: true }, 0.05);
  assert.equal(run.survivor.vault.kind, 'fast');
  assert.ok(run.noises.some((n) => n.radius === Infinity), 'running noise does not mute the loud vault');
});

test('fast vault: one exact infinite-radius noise and event; medium/slow are not exact', () => {
  const g = vaultGame(); g.survivor.vy = CONFIG.SURVIVOR_SPEED;
  step(g, { ...idle, dx: 0, dy: 1, vault: true }, 0.05);
  const loud = g.noises.filter((n) => n.radius === Infinity);
  assert.equal(loud.length, 1);
  assert.deepEqual([loud[0].x, loud[0].y], [g.survivor.vault.to.x, g.survivor.vault.to.y], 'at the landing: heard a vault = he is over there now');
  assert.deepEqual(g.events.find((e) => e.type === 'vault'), { type: 'vault', kind: 'fast' });
  for (const [vy, kind] of [[0.875 * CONFIG.SURVIVOR_SPEED, 'medium'], [0, 'slow']]) {
    const o = vaultGame(); o.survivor.vy = vy;
    step(o, { ...idle, dx: 0, dy: vy ? 1 : 0, vault: true }, 0.05);
    assert.equal(o.survivor.vault.kind, kind);
    assert.ok(!o.noises.some((n) => n.radius === Infinity));
  }
});

test('fast vault pulls a far hunter to the exact spot', () => {
  const g = mk({ rng: () => 0.5 });
  assert.ok(Math.hypot(g.hunter.x - g.survivor.x, g.hunter.y - g.survivor.y) >= 40, 'real map spawns are far apart');
  emitNoise(g, g.survivor, 0, Infinity, 'lastFastVaultAt');
  step(g, idle, 0.05);
  assert.equal(g.hunter.state, 'investigate');
  assert.deepEqual(g.hunter.target, { x: g.survivor.x, y: g.survivor.y });
});

test('hunter lunging at a mid-vault survivor hits', () => {
  const g = mk({ map: vaultMap, rng: () => 0.5 });
  g.survivor.x = 3.5; g.survivor.y = 1.7;
  g.hunter.x = 3.5; g.hunter.y = 3.4; g.hunter.dir = g.hunter.face = { x: 0, y: -1 }; g.hunter.stunUntil = 0.8; // idle (recovering) until the survivor is mid-window
  step(g, { ...idle, vault: true }, 0.05); // slow vault, 1.5 s
  while (g.now < 0.75) step(g, idle, 0.05);
  assert.equal(g.survivor.hits, 0);
  assert.equal(Math.floor(g.survivor.y), 2); // on the window tile
  for (let i = 0; i < 10 && !g.survivor.hits; i++) step(g, idle, 0.05);
  assert.equal(g.survivor.hits, 1);
  assert.ok(g.survivor.vault, 'hit landed while still vaulting');
});

const events = (g, type) => g.events.filter((e) => e.type === type);
const park = (g) => { g.hunter.stunUntil = Infinity; return g; };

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

test('moan every 3-5 s with a radius-6 noise; ironWill silences it, but not while exhausted', () => {
  const g = park(mk({ rng: () => 0.5 })); g.survivor.hits = 1;
  for (let i = 0; i < 250; i++) step(g, idle, 0.05);
  assert.equal(events(g, 'moan').length, 3);
  assert.equal(g.noises.filter((n) => n.radius === CONFIG.MOAN_NOISE_RADIUS).length, 3);
  const q = park(mk({ rng: () => 0.5, perks: ['ironWill'] })); q.survivor.hits = 1;
  for (let i = 0; i < 250; i++) step(q, idle, 0.05);
  assert.equal(events(q, 'moan').length, 0);
  assert.equal(q.noises.filter((n) => n.radius === CONFIG.MOAN_NOISE_RADIUS).length, 0);
  const x = park(mk({ rng: () => 0.5, perks: ['ironWill'] })); x.survivor.hits = 1; x.exhaustLeft = 60;
  for (let i = 0; i < 250; i++) step(x, idle, 0.05);
  assert.equal(events(x, 'moan').length, 3);
  assert.equal(x.noises.filter((n) => n.radius === CONFIG.MOAN_NOISE_RADIUS).length, 3);
});

test('a hit pushes a hit event and sets lastHitAt', () => {
  const g = mk(); const h = g.hunter;
  h.x = g.survivor.x + 0.5; h.y = g.survivor.y; h.dir = h.face = { x: -1, y: 0 };
  for (let i = 0; i < 400 && !events(g, 'hit').length; i++) step(g, idle, 0.05);
  assert.equal(events(g, 'hit').length, 1);
  assert.ok(g.survivor.lastHitAt > 0 && g.survivor.lastHitAt <= g.now);
});

// ---- round 3, task 3: items in the game loop ----
import { useToolbox, buggyLine } from '../src/game.js';
const F = { ...idle, flash: true };
const place = (g, hx, hy, dir = { x: -1, y: 0 }) => { g.survivor.x = 10.5; g.survivor.y = 25.5; g.survivor.dir = { x: 1, y: 0 }; g.hunter.x = hx; g.hunter.y = hy; g.hunter.dir = g.hunter.face = dir; g.hunter.stunUntil = Infinity; };
const lamp = (g) => { g.survivor.item = { kind: 'flashlight', rarity: 0, charges: CONFIG.ITEM_CHARGES.flashlight[0] }; g.hunter.blindSkill = 0; return g; }; // easy: never looks away
const run2 = (g, input, secs) => { for (let i = 0; i < Math.round(secs / 0.05); i++) step(g, input, 0.05); };

test('game starts with closed chests and empty ground', () => {
  const g = mk(); assert.equal(g.chests.length, map.chests.length); assert.ok(g.chests.every((c) => !c.opened)); assert.deepEqual(g.ground, []);
});

test('healing stops blood and moaning', () => {
  const g = park(mk({ rng: () => 0.5 })); g.survivor.hits = 1; g.survivor.item = { kind: 'medkit', charges: 1 };
  run2(g, { ...idle, heal: true }, 10.2);
  assert.equal(events(g, 'heal').length, 1); assert.equal(g.survivor.hits, 0);
  const moans = events(g, 'moan').length, blood = g.blood.length;
  run2(g, idle, 10);
  assert.equal(events(g, 'moan').length, moans);
  assert.ok(g.blood.every((b) => b.t <= 10.5));
  assert.equal(g.blood.length <= blood, true);
});

test('chest hold in the game loop gives an item and emits chest', () => {
  const g = park(mk()); const c = g.chests[0]; g.survivor.x = c.x; g.survivor.y = c.y;
  run2(g, { ...idle, interact: true }, 3.2);
  assert.equal(events(g, 'chest').length, 1); assert.ok(g.survivor.item); assert.equal(c.opened, true);
});

test('flashlight: 1 s in the face (<=4 tiles, in front, LOS) blinds the hunter for 2.5 s; the chase goes on', () => {
  const g = lamp(mk()); place(g, 13.5, 25.5);
  g.hunter.state = 'chase'; g.hunter.lastSeen = { x: 25.5, y: 25.5 };
  run2(g, F, 0.9); assert.equal(events(g, 'blind').length, 0);
  run2(g, F, 0.2); assert.equal(events(g, 'blind').length, 1);
  assert.ok(Math.abs(g.hunter.blindUntil - 3.5) < 0.1);
  assert.equal(g.hunter.state, 'chase'); assert.equal(g.hunter.lunge, null);
  const p = { x: g.hunter.x, y: g.hunter.y }; g.hunter.stunUntil = 0;
  run2(g, idle, 2.3); assert.ok(Math.hypot(g.hunter.x - p.x, g.hunter.y - p.y) > 0.3, 'blind, he gropes on'); // DBD: no longer stands
});

test('flashlight: out of range, behind, off-axis, or through a wall never blinds', () => {
  for (const [x, y] of [[16.5, 25.5], [7.5, 25.5], [13.5, 28.5]]) { const g = lamp(mk()); place(g, x, y); run2(g, F, 2); assert.equal(events(g, 'blind').length, 0, `${x},${y}`); }
  const w = lamp(mk()); w.survivor.x = 17.5; w.survivor.y = 21.5; w.survivor.dir = { x: 1, y: 0 }; w.hunter.x = 25.5; w.hunter.y = 21.5; w.hunter.stunUntil = Infinity;
  run2(w, F, 2); assert.equal(events(w, 'blind').length, 0, 'wall between');
  const n = mk(); place(n, 13.5, 25.5); run2(n, F, 2); assert.equal(events(n, 'blind').length, 0, 'no flashlight');
  const r = lamp(mk()); place(r, 13.5, 25.5); run2(r, idle, 2); assert.equal(events(r, 'blind').length, 0, 'F not held');
});

test('flashlight battery is seconds of light (8 s common): it drains while on, on him or not, then it is gone', () => {
  assert.deepEqual(CONFIG.ITEM_CHARGES.flashlight, [8, 10, 12]);
  const g = lamp(mk()); place(g, 30.5, 25.5); // nobody in the beam
  run2(g, F, 1); assert.ok(Math.abs(g.survivor.item.charges - 7) < 0.06, `${g.survivor.item.charges}`);
  run2(g, idle, 1); assert.ok(Math.abs(g.survivor.item.charges - 7) < 0.06, 'off: no drain');
  run2(g, F, 7.1); assert.equal(g.survivor.item, null);
});

test('buggyLine: first differing line (1-based); toolbox: 3 uses then gone', () => {
  const t = { buggy: 'def f(x):\n    a = 1\n    return a\n', solution: 'def f(x):\n    a = 2\n    return a\n' };
  assert.equal(buggyLine(t), 2); assert.equal(buggyLine({ buggy: 'a', solution: 'a' }), null);
  const g = mk(); assert.equal(useToolbox(g, t), null, 'no toolbox');
  g.survivor.item = { kind: 'toolbox', rarity: 0, charges: CONFIG.ITEM_CHARGES.toolbox[0] };
  const T = (id) => ({ ...t, id });
  assert.equal(useToolbox(g, T('a')), 2); assert.equal(useToolbox(g, T('a')), 2, 're-hint is free');
  assert.equal(g.survivor.item.charges, 2);
  assert.equal(useToolbox(g, T('b')), 2); assert.equal(useToolbox(g, T('c')), 2);
  assert.equal(g.survivor.item, null); assert.equal(useToolbox(g, T('d')), null);
  assert.equal(events(g, 'toolbox').length, 3);
});

test('every real task has a buggy line', async () => {
  const { TASKS } = await import('../data/tasks.js');
  for (const t of TASKS) assert.ok(buggyLine(t) >= 1, t.id);
  for (const t of TASKS) assert.ok(t.bugHint?.length > 10, `${t.id}: toolbox explains the bug`);
  const line = (id) => { const t = TASKS.find((t) => t.id === id); return t.buggy.split('\n')[buggyLine(t) - 1].trim(); };
  assert.equal(line('join-words'), 'return s');
  assert.equal(line('all-positive'), 'return True');
  assert.equal(line('drop-negatives'), 'for x in xs:');
});

test('vault and stage push events', () => {
  const slow = vaultGame();
  step(slow, { ...idle, vault: true }, 0.05);
  assert.deepEqual(slow.events, [{ type: 'vault', kind: 'slow' }]);
  const g = mk();
  applyRunResult(g, 'g0', ok);
  assert.deepEqual(g.events.map((e) => e.type), ['stage']);
  for (let k = 0; k < 2; k++) applyRunResult(g, 'g0', ok); // the last stage sounds too
  assert.equal(g.events.length, 3);
});

// --- round 3 perks ---
const runIn = { ...idle, dx: 1, run: true };
const fixAll = (g) => { for (const x of g.gens) for (let k = 0; k < 3; k++) applyRunResult(g, x.id, ok); };

test('Спринт: run start gives haste, then exhaustion blocks it for 40 s', () => {
  const g = park(mk({ perks: ['sprint'] }));
  step(g, runIn, 0.05); assert.ok(g.survivor.hasteUntil > g.now);
  assert.equal(g.exhaustLeft, CONFIG.EXHAUSTION_TIME);
  run2(g, idle, 5); assert.ok(Math.abs(g.exhaustLeft - 35) < 1e-6); const before = g.survivor.hasteUntil;
  step(g, runIn, 0.05); assert.equal(g.survivor.hasteUntil, before);
  run2(g, idle, 40); step(g, runIn, 0.05); assert.ok(g.survivor.hasteUntil > before);
});

test('Легкий крок: haste after a fast vault only; shares exhaustion with Спринт', () => {
  const g = vaultGame(); g.perks = new Set(['lightStep', 'sprint']); g.hunter.stunUntil = Infinity; g.survivor.vy = CONFIG.SURVIVOR_SPEED;
  step(g, { ...idle, dx: 0, dy: 1, vault: true }, 0.05); assert.equal(g.survivor.vault.kind, 'fast');
  assert.equal(g.survivor.hasteUntil, 0);
  run2(g, idle, 0.6); assert.ok(g.survivor.hasteUntil > g.now); assert.ok(g.exhaustLeft > 0);
  const slow = vaultGame(); slow.perks = new Set(['lightStep']);
  step(slow, { ...idle, vault: true }, 0.05); run2(slow, idle, 1.6);
  assert.equal(slow.survivor.hasteUntil, 0);
});

test('exhaustLeft freezes while running, drops by dt walking, standing', () => {
  const g = park(mk()); g.exhaustLeft = 10;
  run2(g, { ...idle, dx: 1, run: true }, 1); assert.equal(g.exhaustLeft, 10);
  run2(g, { ...idle, dx: -1 }, 1); assert.ok(Math.abs(g.exhaustLeft - 9) < 1e-6);
  run2(g, idle, 1); assert.ok(Math.abs(g.exhaustLeft - 8) < 1e-6);
});

test('haste on hit does not cause exhaustion', () => {
  const g = mk({ perks: ['sprint'] }); g.survivor.hasteUntil = 0;
  step(g, idle, 0.05); assert.equal(g.exhaustLeft, 0);
});

test('Тихо й швидко: fast vault silent once per 30 s', () => {
  const g = vaultGame(); g.perks = new Set(['quietVault']); g.survivor.vy = CONFIG.SURVIVOR_SPEED;
  step(g, { ...idle, dx: 0, dy: 1, vault: true }, 0.05); assert.equal(g.noises.length, 0);
  const g2 = vaultGame(); g2.survivor.vy = CONFIG.SURVIVOR_SPEED; g2.perks = new Set(['quietVault']); g2.quietVaultAt = 0; g2.now = 10;
  step(g2, { ...idle, dx: 0, dy: 1, vault: true }, 0.05); assert.equal(g2.noises.length, 1);
  const g3 = vaultGame(); g3.survivor.vy = CONFIG.SURVIVOR_SPEED; g3.perks = new Set(['quietVault']); g3.quietVaultAt = 0; g3.now = 31;
  step(g3, { ...idle, dx: 0, dy: 1, vault: true }, 0.05); assert.equal(g3.noises.length, 0);
});

test('Самолікування: heals without a medkit in 20 s; medkit still 10 s; nothing without the perk', () => {
  const g = park(mk({ perks: ['selfHeal'] })); g.survivor.hits = 1;
  run2(g, { ...idle, heal: true }, 10.2); assert.equal(g.survivor.hits, 1);
  run2(g, { ...idle, heal: true }, 10); assert.equal(g.survivor.hits, 0);
  const m = park(mk({ perks: ['selfHeal'] })); m.survivor.hits = 1; m.survivor.item = { kind: 'medkit', charges: 1 };
  run2(m, { ...idle, heal: true }, 10.2); assert.equal(m.survivor.hits, 0); assert.equal(m.survivor.item, null);
  const n = park(mk({ perks: [] })); n.survivor.hits = 1; run2(n, { ...idle, heal: true }, 21); assert.equal(n.survivor.hits, 1);
});

test('Мороз по шкірі: facing within 30 deg and 24 tiles, through walls; not behind or far', () => {
  const g = park(mk({ perks: ['spineChill'] })); g.survivor.x = 14.5; g.survivor.y = 16.5;
  g.hunter.x = 24.5; g.hunter.y = 16.5; g.hunter.face = { x: -1, y: 0 }; step(g, idle, 0.05); assert.equal(g.spineChill, true);
  g.hunter.face = { x: 1, y: 0 }; step(g, idle, 0.05); assert.equal(g.spineChill, false);
  g.hunter.face = { x: -1, y: 0 }; g.hunter.x = 40.5; step(g, idle, 0.05); assert.equal(g.spineChill, false);
  g.hunter.x = 24.5; g.hunter.dir = g.hunter.face = { x: -1, y: 0 }; g.hunter.face = { x: 1, y: 0 }; step(g, idle, 0.05); assert.equal(g.spineChill, false); // follows face, not dir
  const n = park(mk({ perks: [] })); n.survivor.x = 14.5; n.survivor.y = 16.5; n.hunter.x = 24.5; n.hunter.y = 16.5; n.hunter.face = { x: -1, y: 0 };
  step(n, idle, 0.05); assert.equal(n.spineChill, false);
});

test('Адреналін: exit opening heals and hastes even while exhausted, no new exhaustion', () => {
  const g = mk({ perks: ['adrenaline'] }); g.survivor.hits = 1; g.exhaustLeft = 999;
  fixAll(g); assert.equal(g.powered, true); assert.equal(g.survivor.hits, 0);
  assert.equal(g.survivor.hasteUntil, g.now + CONFIG.PERK_HASTE_TIME); assert.equal(g.exhaustLeft, 999);
  const n = mk({ perks: [] }); n.survivor.hits = 1; fixAll(n); assert.equal(n.survivor.hits, 1);
});

test('Шукач скарбів: chest items are rarer, charges follow rarity', () => {
  for (const perks of [['treasure'], []]) {
    const g = park(mk({ perks })); const c = g.chests[0]; g.survivor.x = c.x; g.survivor.y = c.y;
    run2(g, { ...idle, interact: true }, 3.2);
    const { kind, rarity, charges } = g.survivor.item;
    assert.equal(charges, CONFIG.ITEM_CHARGES[kind][rarity]);
  }
});

test('very rare flashlight blinds the hunter for 2.9 s', () => {
  const g = lamp(mk()); g.survivor.item.rarity = 2; place(g, 12.5, 25.5);
  run2(g, F, 1.1);
  assert.ok(Math.abs(g.hunter.blindUntil - g.now - 2.9) < 0.2 && g.hunter.blindUntil - g.now > 2.5);
});

test("Рев'ю коду: quiz lasts 4 s longer", () => {
  const q = [{ q: 'x', options: ['a'], answer: 0 }];
  for (const [perks, extra] of [[['codeReview'], 4], [[], 0]]) {
    const g = park(mk({ perks, questions: q, rng: () => 0 }));
    step(g, { ...idle, editorGenId: 'g0' }, 1);
    assert.equal(g.quiz.until, g.now + CONFIG.QUIZ_TIME + extra);
  }
});

test('Адреналін fires once, when the exit opens, not again for extra generators', () => {
  const g = mk({ perks: ['adrenaline'] });
  const fix = (x) => { for (let k = 0; k < 3; k++) applyRunResult(g, x.id, ok); };
  g.gens.slice(0, CONFIG.GENS_REQUIRED).forEach(fix); assert.equal(g.powered, true);
  g.survivor.hits = 1; fix(g.gens[CONFIG.GENS_REQUIRED]);
  assert.equal(g.survivor.hits, 1, 'no second heal');
});

test('pathfinder: walk speed x1.2, a vault at walking speed stays slow', () => {
  assert.equal(mk().survivor.walkSpeed, CONFIG.SURVIVOR_WALK_SPEED);
  const g = mk({ map: vaultMap, rng: () => 0.5, perks: ['pathfinder'] });
  assert.ok(Math.abs(g.survivor.walkSpeed - 1.2 * CONFIG.SURVIVOR_WALK_SPEED) < 1e-9);
  g.survivor.x = 3.5; g.survivor.y = 1.7; g.hunter.x = 5.5; g.hunter.y = 3.5;
  g.survivor.vy = g.survivor.walkSpeed;
  step(g, { ...idle, dx: 0, dy: 1, vault: true }, 0.05);
  assert.ok(g.survivor.vault);
  assert.equal(g.survivor.vault.kind, 'slow');
});

test('hit through a window pushes hitWindow and hitFx; open hit pushes hit', () => {
  const g = mk({ map: vaultMap, rng: () => 0.5 });
  g.survivor.x = 3.5; g.survivor.y = 1.7; g.hunter.x = 3.5; g.hunter.y = 3.1; g.hunter.dir = g.hunter.face = { x: 0, y: -1 };
  g.hunter.lunge = { until: 1 };
  step(g, idle, 0.05);
  assert.ok(events(g, 'hitWindow').length === 1 && !events(g, 'hit').length);
  assert.deepEqual(g.hitFx, { x: g.survivor.x, y: g.survivor.y, t: g.now, viaWindow: true });
  const o = mk({ rng: () => 0.5 });
  o.survivor.x = 10.5; o.survivor.y = 25.5; o.hunter.x = 11.5; o.hunter.y = 25.5; o.hunter.dir = o.hunter.face = { x: -1, y: 0 }; o.hunter.lunge = { until: 1 };
  step(o, idle, 0.05);
  assert.equal(events(o, 'hit').length, 1);
});

test('a lunge start pushes exactly one swing', () => {
  const g = mk({ rng: () => 0.5 });
  g.survivor.x = 10.5; g.survivor.y = 25.5; g.hunter.x = 10.5 + CONFIG.LUNGE_RANGE - 0.1; g.hunter.y = 25.5; g.hunter.dir = g.hunter.face = { x: -1, y: 0 };
  let swings = 0, started = false;
  for (let i = 0; i < 6; i++) { step(g, idle, 0.05); swings += events(g, 'swing').length; g.events.length = 0; started ||= !!g.hunter.lunge; }
  assert.ok(started); assert.equal(swings, 1);
});

const tmIn = { dx: 0, dy: 0, run: false, vault: false, editorGenId: null };
const chaseFor = (g, secs, state = 'chase', input = tmIn) => { for (let i = 0; i < Math.round(secs / 0.05); i++) { g.hunter.state = state; g.hunter.lastSeen = { x: 25.5, y: 25.5 }; step(g, input, 0.05); } };
const staged = (g) => g.gens.filter((x) => x.stage === 1);

test('teammates: TEAM_STAGE_TIME of chase gives one non-final stage', () => {
  const g = mk(); chaseFor(g, CONFIG.TEAM_STAGE_TIME - 0.1);
  assert.equal(staged(g).length, 0);
  chaseFor(g, 0.2);
  assert.equal(staged(g).length, 1);
  assert.equal(g.events.filter((e) => e.type === 'teamStage').length, 1);
  assert.equal(g.events.find((e) => e.type === 'teamStage').genId, staged(g)[0].id);
  assert.ok(g.now - g.teamAt < CONFIG.TEAM_SHOW_TIME);
});

test('teammates: chase time sums across chases', () => {
  const g = mk(); chaseFor(g, CONFIG.TEAM_STAGE_TIME / 2); chaseFor(g, 10, 'patrol'); chaseFor(g, CONFIG.TEAM_STAGE_TIME / 2 + 0.1);
  assert.equal(staged(g).length, 1);
});

test('teammates: never the last stage, never the open editor gen', () => {
  const g = mk(); g.gens.forEach((x) => { x.stage = CONFIG.GEN_STAGES - 1; });
  g.gens[0].stage = 0;
  chaseFor(g, CONFIG.TEAM_STAGE_TIME + 1, 'chase', { ...tmIn, editorGenId: g.gens[0].id });
  assert.equal(g.gens[0].stage, 0);
  assert.ok(g.gens.slice(1).every((x) => x.stage === CONFIG.GEN_STAGES - 1));
  assert.equal(g.events.filter((e) => e.type === 'teamStage').length, 0);
});

test('teammates: stops a regression', () => {
  const g = mk(); g.gens.forEach((x) => { x.stage = CONFIG.GEN_STAGES - 1; });
  const gen = g.gens[1]; gen.stage = 1; gen.regressing = true; gen.regressAt = 1e9;
  chaseFor(g, CONFIG.TEAM_STAGE_TIME + 0.1);
  assert.equal(gen.stage, 2); assert.equal(gen.regressing, false);
});

test('a missed lunge pushes a miss sound event', () => {
  const g = mk({ rng: () => 0.5 });
  g.survivor.x = 10.5; g.survivor.y = 25.5; g.hunter.x = 10.5 + CONFIG.LUNGE_RANGE - 0.1; g.hunter.y = 25.5; g.hunter.dir = g.hunter.face = { x: -1, y: 0 };
  let misses = 0;
  for (let i = 0; i < 30; i++) { if (g.hunter.lunge) g.survivor.x -= 0.4; step(g, idle, 0.05); misses += events(g, 'miss').length; g.events.length = 0; } // dodges away during the lunge
  assert.equal(misses, 1);
});

// --- easy difficulty ---
test('easy: hunter absent for 45 s, then acts', () => {
  const g = mk({ difficulty: 'easy', perks: ['spineChill'] });
  assert.equal(g.hunterAt, CONFIG.EASY_HUNTER_DELAY);
  const h = g.hunter;
  h.x = g.survivor.x + 0.5; h.y = g.survivor.y; h.dir = h.face = { x: -1, y: 0 }; h.face = { x: -1, y: 0 };
  const p = { x: h.x, y: h.y };
  while (g.now < CONFIG.EASY_HUNTER_DELAY - 0.1) {
    step(g, idle, 0.05);
    assert.equal(g.spineChill, false);
  }
  assert.deepEqual({ x: h.x, y: h.y }, p); assert.equal(g.survivor.hits, 0);
  for (let i = 0; i < 400 && g.status === 'playing'; i++) step(g, idle, 0.05);
  assert.equal(g.status, 'lost');
});

test('easy: no flashlight blind and no remembered noise before he appears', () => {
  const g = mk({ difficulty: 'easy' });
  const h = g.hunter, sv = g.survivor;
  h.x = sv.x + 2; h.y = sv.y; sv.dir = { x: 1, y: 0 }; sv.item = { kind: 'flashlight', charges: 8 };
  for (let i = 0; i < 40; i++) step(g, { ...idle, flash: true }, 0.05);
  assert.equal(h.blindUntil, -Infinity);
  emitNoise(g, sv, 0, Infinity);
  step(g, idle, 0.05);
  assert.equal(g.noises.length, 0);
});

test('easy: hunter walks 8 % slower, trick is always plain; normal unchanged', () => {
  const e = mk({ difficulty: 'easy' }).hunter, n = mk().hunter;
  assert.equal(e.speedMult, CONFIG.EASY_SPEED_MULT); assert.deepEqual(e.tricks, { plain: 1 });
  assert.equal(e.pressureBonus, CONFIG.EASY_PALLET_PRESSURE_BONUS); assert.equal(n.pressureBonus ?? 0, 0); assert.equal(e.readBonus, CONFIG.EASY_READ_BONUS);
  assert.equal(n.speedMult ?? 1, 1); assert.equal(mk().hunterAt, 0);
});

test('medium: hard speed and spawn, plain tricks only, never bait; reaction by difficulty', () => {
  const m = mk({ difficulty: 'medium' }), hd = mk({ difficulty: 'hard' }), e = mk({ difficulty: 'easy' });
  assert.equal(m.hunterAt, 0); assert.equal(m.hunter.speedMult ?? 1, 1); assert.equal(m.hunter.giveUpTime ?? CONFIG.CHASE_GIVE_UP, CONFIG.CHASE_GIVE_UP);
  assert.deepEqual(m.hunter.tricks, { plain: 1 }); assert.equal(m.hunter.baitChance, 0); assert.equal(m.hunter.pressureBonus ?? 0, 0);
  assert.equal(hd.hunter.tricks, undefined); assert.equal(m.hunter.guessChance, 0); assert.equal(e.hunter.guessChance, 0); assert.equal(hd.hunter.guessChance ?? CONFIG.GUESS_VAULT_CHANCE, CONFIG.GUESS_VAULT_CHANCE); assert.equal(hd.hunter.baitChance ?? CONFIG.PALLET_BAIT_CHANCE, CONFIG.PALLET_BAIT_CHANCE);
  assert.equal(e.hunter.reaction, CONFIG.EASY_HUNTER_REACTION); assert.equal(m.hunter.reaction, CONFIG.MEDIUM_HUNTER_REACTION); assert.equal(hd.hunter.reaction ?? CONFIG.HUNTER_REACTION, CONFIG.HUNTER_REACTION);
});

test('every real task names its bug kind', async () => {
  const { TASKS } = await import('../data/tasks.js');
  for (const t of TASKS) assert.ok(t.bugKind?.length > 3, t.id);
});

test('toolText: line and kind first, the explanation on request; reviewText names the kind', async () => {
  const { toolText, reviewText } = await import('../src/game.js');
  const t = { buggy: 'a\nb', solution: 'a\nc', bugKind: 'вид', bugHint: 'чому' };
  assert.equal(toolText(t, false), 'Інструменти: помилка в рядку 2 (вид)');
  assert.equal(toolText(t, true), 'Інструменти: помилка в рядку 2 (вид): чому');
  assert.equal(reviewText(t), 'Розбір: вид. чому');
  assert.equal(reviewText(t, true), 'Розбір попередньої задачі: вид. чому');
});

test('no flashlight inside a locker (DBD)', () => {
  const g = lamp(mk()); g.survivor.locker = { id: g.map.lockers[0].id, phase: 'in' };
  step(g, F, 0.05);
  assert.equal(g.survivor.flashOn, false);
});

test('no flashlight while opening a chest or healing (DBD)', () => {
  const g = lamp(park(mk())); const c = g.chests[0]; g.survivor.x = c.x; g.survivor.y = c.y;
  run2(g, { ...F, interact: true }, 1);
  assert.ok(g.survivor.action, 'opening the chest'); assert.equal(g.survivor.flashOn, false);
  const h = lamp(park(mk())); h.survivor.hits = 1; h.perks.add('selfHeal');
  run2(h, { ...F, heal: true }, 1);
  assert.ok(h.survivor.action, 'healing'); assert.equal(h.survivor.flashOn, false);
});

test('healing: movement keys do not cancel it while H is held; let go and the progress is kept (DBD)', () => {
  const g = park(mk()); const sv = g.survivor; sv.hits = 1; sv.item = { kind: 'medkit', rarity: 0, charges: 1 };
  const T = CONFIG.HEAL_TIME[0], x = sv.x;
  run2(g, { ...idle, heal: true, dx: 1 }, T / 2);
  assert.equal(sv.x, x, 'H held: no walking'); assert.equal(sv.action?.kind, 'heal');
  run2(g, idle, 1); assert.equal(sv.action, null);
  run2(g, { ...idle, heal: true }, T / 2 + 0.2);
  assert.equal(sv.hits, 0, 'the second half finishes it');
});

test('flashlight aims at the cursor (input.aim), not the facing', () => {
  const g = lamp(mk()); place(g, 7.5, 25.5, { x: 1, y: 0 }); // behind the survivor's facing, looking at him
  run2(g, { ...F, aim: { x: -1, y: 0 } }, 1.1); assert.equal(events(g, 'blind').length, 1);
});

test('flashlight beam narrows: a hunter at 20 deg off-axis slips out and never gets blinded', () => {
  const g = lamp(mk()); place(g, 13.5, 25.5 + 3 * Math.tan(20 * Math.PI / 180));
  run2(g, F, 0.2); assert.ok(g.flashT > 0, 'lit at first (wide cone)');
  run2(g, F, 2); assert.equal(events(g, 'blind').length, 0);
});

test('flashlight chain: blinding again while he is still blind, timed from the new flash', () => {
  const g = lamp(mk()); g.survivor.item.charges = 3; place(g, 13.5, 25.5);
  run2(g, F, 1.05); assert.equal(events(g, 'blind').length, 1); assert.ok(g.survivor.flashBurstUntil > g.now);
  run2(g, F, 1.0); assert.equal(events(g, 'blind').length, 2);
  assert.ok(Math.abs(g.hunter.blindUntil - g.now - 2.5) < 0.1);
});

test('every quiz question explains its answer', () => {
  for (const q of QUESTIONS) assert.ok(q.explain?.length > 10, `${q.id}: explain`);
});

test('hits taken are counted for the end-of-match summary', () => {
  const g = mk(); assert.equal(g.hitsTaken, 0); const h = g.hunter;
  h.x = g.survivor.x + 0.5; h.y = g.survivor.y; h.dir = h.face = { x: -1, y: 0 };
  for (let i = 0; i < 400 && !events(g, 'hit').length; i++) step(g, idle, 0.05);
  assert.equal(g.hitsTaken, 1);
});
import { QUESTIONS } from '../data/questions.js';

test('flashlight blinds only a hunter facing the survivor', () => {
  const g = lamp(mk()); place(g, 13.5, 25.5, { x: 1, y: 0 }); // in the beam, but looking away
  run2(g, F, 1.5); assert.equal(events(g, 'blind').length, 0);
});

test('hard hunter may look away from the beam; easy never does', () => {
  const g = lamp(mk({ rng: () => 0 })); g.hunter.blindSkill = 2; place(g, 13.5, 25.5); g.hunter.stunUntil = 0; g.hunter.speedMult = 0; g.hunter.recoverUntil = Infinity; // free head, standing
  run2(g, F, 1.5); assert.equal(events(g, 'blind').length, 0, 'looked away in time'); assert.ok(g.hunter.lookAwayUntil > 0);
  const e = lamp(mk({ rng: () => 0 })); e.hunter.blindSkill = 0; place(e, 13.5, 25.5);
  run2(e, F, 1.1); assert.equal(events(e, 'blind').length, 1);
});

test('medium and hard always turn from the light, no dice: only the reaction differs (hard sooner); easy never', () => {
  const at = {};
  for (const k of [1, 2]) {
    const g = lamp(mk({ rng: () => 0.999 })); g.hunter.blindSkill = k; place(g, 13.5, 25.5); g.hunter.stunUntil = 0; g.hunter.speedMult = 0; g.hunter.recoverUntil = Infinity;
    for (let i = 0; i < 30 && !(g.hunter.lookAwayUntil > 0); i++) step(g, F, 0.05);
    at[k] = g.now; assert.ok(g.hunter.lookAwayUntil > 0, `skill ${k} turned`);
    run2(g, F, 3); assert.equal(events(g, 'blind').length, 0, `skill ${k}: never blinded with a free head`);
  }
  assert.ok(at[2] < at[1], JSON.stringify(at));
});

test('with the flashlight on the survivor walks, not runs, and faces the beam', () => {
  const g = lamp(mk()); place(g, 13.5, 25.5);
  const x0 = g.survivor.x;
  run2(g, { ...F, dx: -1, run: true, aim: { x: 1, y: 0 } }, 1); // backing off while lighting him
  assert.equal(g.survivor.running, false);
  assert.ok(x0 - g.survivor.x > g.survivor.walkSpeed * 0.8, `full walking pace, moved ${x0 - g.survivor.x}`);
  assert.deepEqual(g.survivor.aim, { x: 1, y: 0 }, 'the body faces the beam');
});

test('a stunned or breaking hunter cannot turn from the light: hard gets blinded then', () => {
  const g = lamp(mk({ rng: () => 0 })); g.hunter.blindSkill = 2; place(g, 13.5, 25.5); // place(): stunned
  run2(g, F, 1.1); assert.equal(events(g, 'blind').length, 1);
});

test('backing off while lighting his face: medium/hard lunge in time and the blow lands; easy just gets blinded', () => {
  for (const [difficulty, want] of [['easy', 'blind'], ['medium', 'hit'], ['hard', 'hit']]) for (const seed of [1, 2, 3]) {
    const g = mk({ difficulty, rng: mulberry32(seed) }); g.hunterAt = 0; const sv = g.survivor, h = g.hunter;
    sv.x = 24.5; sv.y = 26.5; h.x = 29.5; h.y = 26.5; h.dir = h.face = { x: -1, y: 0 };
    sv.item = { kind: 'flashlight', rarity: 0, charges: 99 };
    let first = null;
    for (let i = 0; i < 120 && !first; i++) {
      g.events.length = 0; step(g, { ...idle, dx: -1, flash: true, aim: { x: h.x - sv.x, y: h.y - sv.y } }, 0.05);
      const e = g.events.map((x) => x.type);
      if (e.includes('hit')) first = 'hit'; else if (e.includes('blind') && !h.lunge) first = 'blind'; // blinded mid-lunge: the blow still lands
    }
    assert.equal(first, want, `${difficulty} seed ${seed}`);
  }
});

test('flashlight progress decays slowly when the beam slips off, not reset', () => {
  const g = lamp(mk()); place(g, 13.5, 25.5);
  run2(g, F, 0.6); const t = g.flashT;
  run2(g, idle, 0.2); assert.ok(g.flashT > 0.3 && g.flashT < t, `decayed to ${g.flashT}`);
  run2(g, F, 0.75); assert.equal(events(g, 'blind').length, 1, 'kept progress: blind sooner than a fresh 1 s');
});

test('a flick of the light does not bait an early lunge: only when nearly blind he swings from farther', () => {
  for (const [flashT, want] of [[0.1, false], [0.6, true]]) {
    const g = mk({ difficulty: 'hard', rng: () => 0.9 }); g.hunterAt = 0; const sv = g.survivor, h = g.hunter;
    sv.x = 24.5; sv.y = 26.5; h.x = 24.5 + CONFIG.LUNGE_RANGE + 0.6; h.y = 26.5; h.dir = h.face = { x: -1, y: 0 };
    h.state = 'chase'; h.lastSeen = { x: sv.x, y: sv.y }; h.lastSeenAt = 0; h.seen = [{ t: -1, s: { ...sv } }];
    sv.item = { kind: 'flashlight', rarity: 0, charges: 99 }; g.flashT = flashT;
    step(g, { ...idle, flash: true, aim: { x: 1, y: 0 } }, 0.05);
    assert.equal(!!h.lunge, want, `flashT ${flashT}`);
  }
});

test('Shift makes a quick action at once (author): a vault from a standstill with Shift held is medium, not slow; fast still needs the run-up', () => {
  const g = vaultGame(); g.survivor.runup = 0;
  step(g, { ...idle, run: true, vault: true }, 0.05);
  assert.equal(g.survivor.vault.kind, 'medium');
  const w = vaultGame(); w.survivor.runup = 0;
  step(w, { ...idle, vault: true }, 0.05);
  assert.equal(w.survivor.vault.kind, 'slow', 'no Shift: slow');
});
