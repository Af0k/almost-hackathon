import { CONFIG } from './config.js';
import { createSurvivor, updateSurvivor, hitSurvivor } from './survivor.js';
import { createHunter, updateHunter } from './hunter.js';
import { createWindowState } from './windows.js';
import { isSolid } from './map.js';

const NOISE_KEEP = 10;

export function createGame({ map, tasks, questions = [], perk, rng = Math.random }) {
  const s = { status: 'playing', now: 0, map, tasks, questions, perk, rng, survivor: createSurvivor(map.survivorSpawn),
    hunter: createHunter(map.hunterSpawn), windows: createWindowState(), gens: [], noises: [], exitOpen: false,
    quiz: null, usedTaskIds: new Set(), lastNoiseAt: -Infinity, lastRunNoiseAt: -Infinity, lastVaultNoiseAt: -Infinity };
  map.gens.slice(0, 4).forEach((g, i) => {
    const task = pickTask(s, i === 0 ? 1 : 2);
    s.gens.push({ id: g.id, x: g.x, y: g.y, task, code: task.buggy, fixed: false, breaks: 0, failedOnce: false, runLockedUntil: 0 });
  });
  return s;
}

export function pickTask(s, maxLevel, excludeId) {
  const allowed = (t) => t.level <= maxLevel && t.id !== excludeId;
  const fresh = s.tasks.filter((t) => allowed(t) && !s.usedTaskIds.has(t.id));
  // pool exhausted: reuse the least recently used task (Set keeps insertion order)
  const t = fresh.length ? fresh[Math.floor(s.rng() * fresh.length)]
    : [...s.usedTaskIds].map((id) => s.tasks.find((t) => t.id === id)).find(allowed)
      ?? s.tasks.find((t) => t.level <= maxLevel) ?? s.tasks[0];
  s.usedTaskIds.delete(t.id); s.usedTaskIds.add(t.id); // move to most recent
  return t;
}

export const canRun = (s, genId) => s.now >= s.gens.find((g) => g.id === genId).runLockedUntil;

export function emitNoise(s, pos, errorRadius, hearRadius = Infinity, k = hearRadius === Infinity ? 'lastNoiseAt' : 'lastRunNoiseAt') {
  // separate dedup clocks (k): running, vault and failed-run/quiz noises never suppress each other
  if (s.now - s[k] < CONFIG.NOISE_DEDUP - 1e-9) return false;
  let p = { x: pos.x, y: pos.y }; // fallback: exact position (never in a wall)
  for (let i = 0; i < CONFIG.NOISE_TRIES; i++) {
    const a = s.rng() * 2 * Math.PI, r = Math.sqrt(s.rng()) * errorRadius;
    const c = { x: pos.x + Math.cos(a) * r, y: pos.y + Math.sin(a) * r };
    if (!isSolid(s.map, Math.floor(c.x), Math.floor(c.y))) { p = c; break; }
  }
  s.noises.push({ x: p.x, y: p.y, t: s.now, radius: hearRadius });
  s[k] = s.now;
  return true;
}

const failNoise = (s, quiet) => emitNoise(s, s.survivor, quiet ? CONFIG.NOISE_ERROR_QUIET : CONFIG.NOISE_ERROR);

export function applyRunResult(s, genId, r) {
  const g = s.gens.find((g) => g.id === genId);
  if (r.passed === r.total && !r.error && !r.timeout) {
    g.fixed = true;
    if (s.gens.filter((x) => x.fixed).length >= CONFIG.GENS_REQUIRED) s.exitOpen = true;
    return;
  }
  g.runLockedUntil = s.now + CONFIG.RUN_LOCK;
  failNoise(s, s.perk === 'quietKeys' && !g.failedOnce);
  g.failedOnce = true;
}

export function answerQuiz(s, correct) {
  s.quiz = null;
  if (!correct) failNoise(s, false);
}

export function breakGenerator(s, genId) {
  if (s.exitOpen) return;
  const g = s.gens.find((g) => g.id === genId);
  g.fixed = false; g.breaks++;
  g.task = pickTask(s, 1, g.task.id); g.code = g.task.buggy;
}

export const visibleResult = (s, r) => {
  const v = { passed: r.passed, total: r.total, error: r.error };
  if (s.perk === 'debugger') v.firstFail = r.firstFail ?? null;
  return v;
};

export function step(s, input, dt) {
  if (s.status !== 'playing') return;
  s.now += dt;
  updateSurvivor(s.survivor, input, s.map, s.windows, s.now, dt);
  if (s.survivor.running) emitNoise(s, s.survivor, CONFIG.RUN_NOISE_ERROR, CONFIG.RUN_NOISE_RADIUS);
  const v = s.survivor.vault;
  if (v && v.start === s.now && v.kind !== 'slow') emitNoise(s, s.survivor, CONFIG.VAULT_NOISE_ERROR, CONFIG.VAULT_NOISE_RADIUS, 'lastVaultNoiseAt');

  if (input.editorGenId != null && !s.quiz && s.questions.length && s.rng() < CONFIG.QUIZ_CHANCE_PER_SEC * dt) {
    s.quiz = { question: s.questions[Math.floor(s.rng() * s.questions.length)], until: s.now + CONFIG.QUIZ_TIME };
  }
  if (s.quiz && s.now >= s.quiz.until) answerQuiz(s, false);

  const world = { map: s.map, survivor: s.survivor, gens: s.gens, noises: s.noises, exitOpen: s.exitOpen };
  for (const e of updateHunter(s.hunter, world, s.now, dt, s.rng)) {
    if (e.type === 'hit' && hitSurvivor(s.survivor, s.now) === 'down') s.status = 'lost';
    else if (e.type === 'break') breakGenerator(s, e.genId);
  }
  s.noises = s.noises.filter((n) => n.t > s.now - NOISE_KEEP);

  const sv = s.survivor;
  if (s.status === 'playing' && s.exitOpen && Math.floor(sv.x) === Math.floor(s.map.exit.x) && Math.floor(sv.y) === Math.floor(s.map.exit.y)) s.status = 'won';
}
