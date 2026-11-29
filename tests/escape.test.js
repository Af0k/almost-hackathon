import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { MAP_ROWS } from '../src/map-data.js';
import { CONFIG } from '../src/config.js';
import { createGame, step, applyRunResult } from '../src/game.js';

const ok = { passed: 1, total: 1, error: null, timeout: false };
const idle = { dx: 0, dy: 0, run: false, vault: false, interact: false, editorGenId: null };
const E = { ...idle, interact: true };
const mk = (o = {}) => { const g = createGame({ map: parseMap(MAP_ROWS), tasks: [{ id: 't', buggy: 'b', level: 1 }], rng: () => 0.5, ...o }); g.hunter.stunUntil = Infinity; return g; }; // present (he keeps noises) but frozen
const run = (g, t, input = idle) => { for (let i = 0; i < Math.round(t / 0.05); i++) step(g, input, 0.05); };
const fix = (g, n) => g.gens.slice(0, n).forEach((x) => { for (let k = 0; k < CONFIG.GEN_STAGES; k++) applyRunResult(g, x.id, ok); });
const at = (g, p) => Object.assign(g.survivor, { x: p.x, y: p.y });

test('gate: the lever does nothing unpowered; held 10 s (progress kept) it opens loudly and starts the collapse', () => {
  const g = mk(), x = g.gates.find((q) => q.y > 20); // the bottom-left one
  at(g, x.lever);
  run(g, 1, E); assert.equal(x.progress, 0);
  fix(g, CONFIG.GENS_REQUIRED); assert.equal(g.powered, true);
  run(g, 4, E); run(g, 1); assert.ok(Math.abs(x.progress - 4) < 1e-6, 'kept after letting go');
  run(g, CONFIG.GATE_OPEN_TIME - 4 - 0.1, E); assert.equal(x.open, false);
  run(g, 0.15, E);
  const [l, mid, r] = x.tiles, tile = ([tx, ty]) => g.map.tiles[ty][tx];
  assert.equal(x.open, false, 'the leaves start to part'); assert.ok(x.slideStart != null);
  assert.ok(g.events.some((e) => e.type === 'gateSlide'), 'the rusty grinding');
  const upTo = (t) => { while (g.now - x.slideStart < t - 1e-9) step(g, idle, 0.05); };
  upTo(CONFIG.GATE_SLIDE_TIME / 3 - 0.05); assert.equal(tile(mid), 'X', 'gap under 1 tile: shut');
  upTo(CONFIG.GATE_SLIDE_TIME / 3 + 0.05); assert.deepEqual([tile(l), tile(mid), tile(r)], ['X', '.', 'X'], 'gap of 1 tile: the middle is free');
  upTo(CONFIG.GATE_SLIDE_TIME - 0.05); assert.equal(x.open, false);
  upTo(CONFIG.GATE_SLIDE_TIME);
  assert.equal(x.open, true);
  for (const [tx, ty] of x.tiles) assert.equal(g.map.tiles[ty][tx], '.');
  assert.ok(g.events.some((e) => e.type === 'gateOpen'));
  assert.ok(g.noises.some((n) => n.radius === Infinity && n.x === x.lever.x && n.y === x.lever.y), 'exact spot');
  assert.ok(Math.abs(g.collapseUntil - (x.slideStart + CONFIG.ENDGAME_TIME)) < 1e-6, 'from the lever, not the end of the slide');
  at(g, x); step(g, idle, 0.05); assert.equal(g.status, 'playing', 'the gateway is not the exit yet');
  at(g, { x: x.x, y: 39.9 }); step(g, idle, 0.05); assert.equal(g.status, 'playing');
  at(g, { x: x.x, y: 40.1 }); step(g, idle, 0.05);
  assert.equal(g.status, 'won', 'crossed the exit line at the end of the corridor');
});

test('gates in opposite corners: bottom-left and top-right; out through the top one (up to its line) wins too', () => {
  const g = mk(), bot = g.gates.find((q) => q.y === 36.5), top = g.gates.find((q) => q.y === 5.5);
  assert.ok(bot.x < 12 && top.x > 36 && g.gates.length === 2);
  assert.ok(top.lever.x > top.x && top.lever.y === 6.5, 'lever inside, to the right');
  fix(g, CONFIG.GENS_REQUIRED); at(g, top.lever);
  run(g, CONFIG.GATE_OPEN_TIME + 0.1, E); run(g, CONFIG.GATE_SLIDE_TIME); assert.equal(top.open, true);
  at(g, { x: top.x, y: 4.5 }); step(g, idle, 0.05); assert.equal(g.status, 'playing', 'in the corridor');
  at(g, { x: top.x, y: 2.1 }); step(g, idle, 0.05); assert.equal(g.status, 'playing');
  at(g, { x: top.x, y: 1.9 }); step(g, idle, 0.05);
  assert.equal(g.status, 'won', 'crossed the exit line up at the end of the corridor');
});

test('gate: when the collapse runs out the survivor loses', () => {
  const g = mk(); fix(g, CONFIG.GENS_REQUIRED); at(g, g.gates[1].lever);
  run(g, CONFIG.GATE_OPEN_TIME + 0.1, E); run(g, CONFIG.GATE_SLIDE_TIME);
  assert.equal(g.gates[1].open, true);
  run(g, CONFIG.ENDGAME_TIME - CONFIG.GATE_SLIDE_TIME - 1); assert.equal(g.status, 'playing');
  run(g, 1.1); assert.equal(g.status, 'lost');
});

test('gate: walking or a closed gate does not count', () => {
  const g = mk(); fix(g, CONFIG.GENS_REQUIRED); at(g, g.gates[0].lever);
  run(g, 2, { ...E, dx: 0.0001 }); assert.equal(g.gates[0].progress, 0);
  at(g, g.gates[0]); step(g, idle, 0.05); assert.equal(g.status, 'playing');
});

test('hatch: one spot picked by rng, opens at 2 gens; E jumps in 0.8 s and wins even if hit "down" mid-jump', () => {
  const m = parseMap(MAP_ROWS);
  assert.deepEqual([...new Set([0, 0.3, 0.6, 0.99].map((r) => JSON.stringify(createGame({ map: m, tasks: [{ id: 't', buggy: 'b', level: 1 }], rng: () => r }).hatch)))].length, 4);
  const g = mk(), hz = g.hatch;
  fix(g, CONFIG.HATCH_GENS - 1); assert.equal(hz.open, false);
  fix(g, CONFIG.HATCH_GENS); assert.equal(hz.open, true); assert.ok(g.events.some((e) => e.type === 'hatchOpen'));
  at(g, { x: hz.x + 0.8, y: hz.y });
  step(g, E, 0.05); assert.ok(g.survivor.jump);
  g.survivor.hits = 1; g.hunter.lunge = { until: g.now + 1 }; g.hunter.stunUntil = 0; Object.assign(g.hunter, { x: hz.x + 1.2, y: hz.y }); // the last blow lands mid-jump
  run(g, CONFIG.HATCH_JUMP_TIME - 0.1);
  assert.equal(g.survivor.hits, 2); assert.equal(g.status, 'playing');
  run(g, 0.1); assert.equal(g.status, 'won');
});

test('hunter: sees the open hatch, walks over and shuts it in 1 s: gates powered, collapse started, the hatch is gone', () => {
  const g = mk(), hz = g.hatch; g.hunter.stunUntil = 0;
  fix(g, CONFIG.HATCH_GENS); assert.equal(g.powered, false);
  at(g, { x: 46.5, y: 6.5 }); // far away, out of his sight
  Object.assign(g.hunter, { x: hz.x + 3, y: hz.y, face: { x: -1, y: 0 }, dir: { x: -1, y: 0 } });
  run(g, 1.2); assert.ok(g.hunter.closing?.until, 'arrived and closing');
  assert.equal(hz.open, true);
  run(g, CONFIG.HATCH_CLOSE_TIME + 0.1);
  assert.equal(hz.open, false); assert.equal(hz.closed, true);
  assert.equal(g.powered, true); assert.ok(g.collapseUntil > g.now);
  fix(g, CONFIG.HATCH_GENS + 1); assert.equal(hz.open, false, 'stays shut');
});

test('hunter: with the gates powered he patrols from one lever to the other', () => {
  const g = mk(); g.hunter.stunUntil = 0; fix(g, CONFIG.GENS_REQUIRED); g.hatch = null; g.noises.length = 0; // not the finished-gen clues
  Object.assign(g.hunter, { target: null, state: 'patrol' });
  at(g, { x: 24.5, y: 6.5 });
  const seen = new Set();
  for (let i = 0; i < 2400 && seen.size < 2; i++) { step(g, idle, 0.05); if (g.hunter.target?.gateId) seen.add(g.hunter.target.gateId); }
  assert.deepEqual([...seen].sort(), ['x0', 'x1']);
});

test('render: gates closed/powered/open with lever progress, hatch open/shut, collapse timer, jump draw without errors', async () => {
  const { render } = await import('../src/render.js');
  const ctx = new Proxy({ canvas: { width: 960, height: 640 } }, { get: (o, k) => k in o ? o[k] : k === 'createRadialGradient' || k === 'measureText' ? () => ({ addColorStop() {}, width: 10 }) : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  const g = mk(), [a, b] = g.gates;
  at(g, a.lever); assert.doesNotThrow(() => render(ctx, g, {}));
  fix(g, CONFIG.GENS_REQUIRED); run(g, 3, E);
  assert.equal(g.survivor.lever, a.id); assert.doesNotThrow(() => render(ctx, g, {}));
  run(g, CONFIG.GATE_OPEN_TIME - 3 + 0.1, E); assert.equal(a.open, false); assert.doesNotThrow(() => render(ctx, g, {})); // sliding
  run(g, CONFIG.GATE_SLIDE_TIME); assert.equal(a.open, true); b.progress = 4;
  at(g, g.hatch); assert.doesNotThrow(() => render(ctx, g, {}));
  step(g, idle, 0.05); step(g, E, 0.05); assert.ok(g.survivor.jump); assert.doesNotThrow(() => render(ctx, g, {}));
  g.hatch.open = false; g.hatch.closed = true; g.survivor.jump = null; assert.doesNotThrow(() => render(ctx, g, {}));
  assert.doesNotThrow(() => render(ctx, g, { bare: true }));
});

test('hatch shut by the hunter: Adrenaline fires (healed, haste) as when the gates get power', () => {
  const g = mk({ perks: ['adrenaline'] }), hz = g.hatch; g.hunter.stunUntil = 0;
  fix(g, CONFIG.HATCH_GENS); g.survivor.hits = 1;
  at(g, { x: 46.5, y: 6.5 });
  Object.assign(g.hunter, { x: hz.x + 3, y: hz.y, face: { x: -1, y: 0 }, dir: { x: -1, y: 0 } });
  run(g, 1.2 + CONFIG.HATCH_CLOSE_TIME + 0.1);
  assert.equal(hz.closed, true);
  assert.equal(g.survivor.hits, 0);
  assert.ok(g.survivor.hasteUntil > g.now);
});

test('gate: a hit stops the lever until E is pressed again; progress is kept', () => {
  const g = mk(); fix(g, CONFIG.GENS_REQUIRED); const gt = g.gates[0]; at(g, gt.lever);
  run(g, 3, E); const p = gt.progress; assert.ok(p > 2.9);
  g.survivor.leverStop = true; // what a hit sets (hit itself is driven by the hunter; see game.js)
  run(g, 1, E); assert.equal(gt.progress, p, 'held through the hit: no progress');
  run(g, 0.1); run(g, 1, E); assert.ok(gt.progress > p, 'pressed again: goes on from where it was');
});

test('render: lever box lights 0..3 red lamps at 1/3, 2/3, full; leaves part while sliding; exit line drawn', async () => {
  const { render } = await import('../src/render.js');
  let lit = 0, rects = [], fs = '';
  const ctx = new Proxy({ canvas: { width: 960, height: 640 } }, { get: (o, k) => k in o ? o[k] : k === 'createRadialGradient' || k === 'measureText' ? () => ({ addColorStop() {}, width: 10 }) : k === 'arc' ? () => { if (fs === '#ff3030') lit++; } : k === 'fillRect' ? (...r) => rects.push([fs, ...r]) : () => {}, set: (o, k, v) => { o[k] = v; if (k === 'fillStyle') fs = v; return true; } });
  const g = mk(), a = g.gates[0], b = g.gates[1];
  const draw = () => { lit = 0; rects = []; assert.doesNotThrow(() => render(ctx, g, { bare: true })); return lit; };
  at(g, a.lever);
  assert.equal(draw(), 0, 'closed');
  fix(g, CONFIG.GENS_REQUIRED); assert.equal(draw(), 0, 'powered, progress 0');
  b.progress = 0.01; a.progress = CONFIG.GATE_OPEN_TIME / 3; assert.equal(draw(), 1);
  a.progress = CONFIG.GATE_OPEN_TIME * 2 / 3; assert.equal(draw(), 2);
  const leaves = () => rects.filter((r) => r[0] === '#2a1214').length;
  draw(); const shut = leaves();
  a.progress = CONFIG.GATE_OPEN_TIME; a.slideStart = g.now - CONFIG.GATE_SLIDE_TIME / 2; assert.equal(draw(), 3, 'sliding');
  assert.equal(leaves(), shut, 'both leaves still there, half drawn back');
  a.open = true; draw(); assert.equal(leaves(), shut - 2, 'open: no leaves left');
  b.progress = 0; draw(); assert.ok(rects.some((r) => r[0] === '#6bd68a'), 'exit line');
});

test('gate: a hunter who sees newly lit lever lamps goes to check that lever; the same lamps again do not pull him', () => {
  const g = mk(); g.hunter.stunUntil = 0; fix(g, CONFIG.GENS_REQUIRED); const gt = g.gates.find((q) => q.y > 20); g.noises.length = 0; // not the finished-gen clues
  at(g, { x: 46.5, y: 6.5 }); // far away, unseen
  Object.assign(g.hunter, { x: gt.lever.x + 4, y: gt.lever.y, state: 'patrol', target: null });
  gt.progress = CONFIG.GATE_OPEN_TIME / 3 + 0.1; // one lamp lit
  step(g, idle, 0.05);
  assert.equal(g.hunter.state, 'investigate');
  assert.ok(Math.hypot(g.hunter.target.x - gt.lever.x, g.hunter.target.y - gt.lever.y) < 0.01);
  Object.assign(g.hunter, { state: 'patrol', target: null }); step(g, idle, 0.05);
  assert.notEqual(g.hunter.state, 'investigate', 'already seen');
});

test('a correct stage is silent; a fully fixed generator is seen by the hunter across the map (DBD), exactly where it is', () => {
  const g = mk(), gen = g.gens[0];
  const ok1 = () => applyRunResult(g, gen.id, ok);
  ok1(); assert.equal(g.noises.length, 0, 'stage 1 done: no clue');
  ok1(); assert.equal(g.noises.length, 0, 'stage 2 done: no clue');
  ok1(); assert.equal(gen.fixed, true);
  const n = g.noises.at(-1);
  assert.deepEqual([n.x, n.y, n.radius], [gen.x, gen.y, Infinity]);
});
