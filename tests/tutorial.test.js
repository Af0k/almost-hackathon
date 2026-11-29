import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { MAP_ROWS } from '../src/map-data.js';
import { TASKS } from '../data/tasks.js';
import { QUESTIONS } from '../data/questions.js';
import { createGame, step, applyRunResult, answerQuiz } from '../src/game.js';
import { createTutorial, STEPS } from '../src/tutorial.js';
import { CONFIG } from '../src/config.js';

const idle = { dx: 0, dy: 0, run: false, vault: false, interact: false, editorGenId: null };
const mk = () => { const s = createGame({ map: parseMap(MAP_ROWS), tasks: TASKS, questions: QUESTIONS, rng: () => 0.5, difficulty: 'easy', tutorial: true }); return { s, t: createTutorial(s) }; };
// one frame: step + tutorial, events consumed like sound.tick
const frame = (s, t, input = idle, dt = 0.05) => { step(s, input, dt); const r = t.tick(s.events); s.events.length = 0; return r; };
const settle = (s, t) => { let r; for (let i = 0; i < 30; i++) r = frame(s, t); return r; }; // past «Готово!»
const ev = (s, t, type) => { s.events.push({ type }); frame(s, t, idle, 0); return settle(s, t); };

test('tutorial: every step counts from its own state or event', () => {
  const { s, t } = mk(), sv = s.survivor;
  assert.equal(t.tick([]).n, 1);
  sv.x += 3.5; assert.equal(settle(s, t).n, 2);
  for (let i = 0; i < 40; i++) { sv.running = true; sv.vx = 0; t.tick([]); s.now += 0.05; }
  assert.equal(t.tick([]).n, 2, 'Shift into a wall is no run');
  for (let i = 0; i < 40; i++) { sv.running = true; sv.vx = 6; t.tick([]); s.now += 0.05; }
  assert.equal(settle(s, t).n, 3);
  assert.equal(sv.item.kind, 'toolbox');
  const g = s.gens[0]; applyRunResult(s, g.id, { passed: 1, total: 1 }); frame(s, t, idle, 0); assert.equal(settle(s, t).n, 4);
  const q1 = s.quiz.question; answerQuiz(s, false); let r = settle(s, t); assert.equal(r.n, 4, 'a wrong answer does not count'); assert.match(r.text, /Неправильно/); assert.ok(s.quiz && s.quiz.question !== q1, 'a new question');
  answerQuiz(s, true); assert.equal(settle(s, t).n, 5);
  assert.equal(ev(s, t, 'chest').n, 6);
  sv.vault = { pallet: true }; assert.match(t.tick([{ type: 'vault' }]).text, /палета/, 'a pallet is not a window'); sv.vault = null;
  assert.equal(ev(s, t, 'vault').n, 7);
  assert.equal(s.hunter.stunUntil, -Infinity, 'awake for the pallet');
  assert.match(t.tick([{ type: 'palletDrop' }]).text, /Мимо/, 'a drop that misses him does not count');
  assert.equal(ev(s, t, 'palletStun').n, 8);
  assert.equal(s.hunter.stunUntil, Infinity, 'asleep again');
  sv.hits = 1; assert.match(t.tick([]).text, /вилікувано/); assert.equal(sv.hits, 0, 'into the locker unhurt: a moan would give him away');
  sv.locker = { phase: 'in', fast: true }; let lr = t.tick([]); assert.match(lr.text, /З бігу/); assert.equal(s.hunter.stunUntil, Infinity, 'a loud run-in: no walk-by');
  sv.locker = null; lr = t.tick([{ type: 'lockerOut' }]); assert.equal(lr.n, 8); assert.match(lr.text, /З бігу/);
  lr = ev(s, t, 'lockerOut'); assert.equal(lr.n, 8, 'out before he passed: not yet'); assert.match(lr.text, /Зарано/);
  sv.locker = { phase: 'in' }; t.tick([]); assert.equal(s.hunter.stunUntil, -Infinity, 'climbing in wakes him');
  Object.assign(s.hunter, { x: sv.x + 1, y: sv.y }); t.tick([]); Object.assign(s.hunter, { x: sv.x + 6, y: sv.y }); lr = t.tick([]);
  assert.match(lr.text, /пішов/); sv.locker = null; assert.equal(ev(s, t, 'lockerOut').n, 9);
  assert.equal(sv.item.kind, 'flashlight');
  sv.item.charges = 0; assert.match(t.tick([]).text, /новий ліхтарик/); assert.ok(sv.item.charges > 0);
  assert.equal(ev(s, t, 'blind').n, 10);
  sv.hits = 1; frame(s, t, idle, 0); assert.equal(sv.item.kind, 'medkit');
  sv.item = { kind: 'toolbox', rarity: 0, charges: 1 }; t.tick([]); assert.equal(sv.item.kind, 'medkit', 'a swapped-away medkit comes back');
  assert.equal(ev(s, t, 'heal').n, 11);
  assert.ok(!s.hatch.open);
  Object.assign(sv, { x: s.hatch.x + 1, y: s.hatch.y }); assert.equal(settle(s, t).n, 12);
  assert.ok(s.powered);
  assert.equal(ev(s, t, 'gateOpen').n, 13);
  s.status = 'won'; t.tick([]); assert.equal(settle(s, t).finished, true);
});

test('tutorial: hits never down, a locker grab does nothing, no collapse', () => {
  const { s } = mk(), sv = s.survivor;
  s.hunter.stunUntil = -Infinity;
  for (let i = 0; i < 3; i++) { Object.assign(s.hunter, { x: sv.x + 0.5, y: sv.y, lunge: { until: s.now + 1 }, recoverUntil: 0 }); step(s, idle, 0.05); }
  assert.equal(s.status, 'playing'); assert.equal(sv.hits, 1);
  sv.locker = { id: 'l0', phase: 'enter', start: s.now };
  Object.assign(s.hunter, { x: sv.x + 0.3, y: sv.y, lunge: null, opening: null });
  step(s, idle, 0.05);
  assert.equal(s.status, 'playing');
  s.collapseUntil = s.now; step(s, idle, 0.05); assert.equal(s.status, 'playing');
});

test('tutorial: the hunter sleeps between steps', () => {
  const { s, t } = mk(), p = { x: s.hunter.x, y: s.hunter.y };
  for (let i = 0; i < 100; i++) frame(s, t);
  assert.deepEqual({ x: s.hunter.x, y: s.hunter.y }, p);
  assert.equal(s.survivor.hits, 0);
});

test('tutorial: skipping every step reaches the end', () => {
  const { s, t } = mk();
  for (let i = 0; i < STEPS.length; i++) { assert.equal(frame(s, t).n, i + 1); t.skip(); }
  assert.equal(frame(s, t).finished, true);
  assert.ok(s.gates.some((g) => g.slideStart != null));
});

test('tutorial: no random quiz', () => {
  const s = createGame({ map: parseMap(MAP_ROWS), tasks: TASKS, questions: QUESTIONS, rng: () => 0, tutorial: true });
  step(s, { ...idle, editorGenId: s.gens[0].id }, 1);
  assert.equal(s.quiz, null);
  assert.ok(CONFIG.QUIZ_CHANCE_PER_SEC > 0);
});

test('tutorial: a hunter put to sleep is no longer chasing (chase music stops)', () => {
  const { s, t } = mk(); s.hunter.state = 'chase'; s.hunter.lastSeen = { x: s.survivor.x, y: s.survivor.y };
  t.skip(); frame(s, t); // moving to a step without the hunt puts him to sleep
  assert.notEqual(s.hunter.state, 'chase');
});
