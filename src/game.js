import { CONFIG } from './config.js';
import { createSurvivor, updateSurvivor, updateAction, updateLocker, hitSurvivor, palletKey } from './survivor.js';
import { createHunter, updateHunter, blindHunter } from './hunter.js';
import { createWindowState, isLockedForSurvivor } from './windows.js';
import { isSolid, hasLineOfSight } from './map.js';
import { checkLinger, dropPallet, updateDrop } from './pallets.js';
import { updateScratches } from './scratches.js';

const NOISE_KEEP = 10;

export function createGame({ map, tasks, questions = [], perks = [], rng = Math.random, difficulty = 'hard', tutorial = false }) {
  const s = { status: 'playing', now: 0, map, tasks, questions, perks: new Set(perks), rng, survivor: createSurvivor(map.survivorSpawn),
    hunter: createHunter(map.hunterSpawn), windows: createWindowState(), gens: [], noises: [], events: [], chests: map.chests.map((c) => ({ ...c, opened: false })), ground: [], flashT: 0, hitsTaken: 0, blood: [], scratches: [], scratchAcc: 0, lastBloodAt: -Infinity, nextMoanAt: null, lastMoanNoiseAt: -Infinity, powered: false, collapseUntil: null, gates: map.gates.map((x) => ({ ...x, progress: 0, open: false })),
    quiz: null, usedTaskIds: new Set(), hintedTasks: new Set(), lastNoiseAt: -Infinity, lastRunNoiseAt: -Infinity, lastVaultNoiseAt: -Infinity, lastLockerNoiseAt: -Infinity,
    exhaustLeft: 0, quietVaultAt: -Infinity, lastFastVaultAt: -Infinity, spineChill: false, teamChase: 0, teamAt: -Infinity };
  s.hunterAt = 0;
  if (difficulty === 'easy') { s.hunter.blindSkill = 0; s.hunterAt = CONFIG.EASY_HUNTER_DELAY; s.hunter.speedMult = CONFIG.EASY_SPEED_MULT; s.hunter.tricks = { plain: 1 }; s.hunter.pressureBonus = CONFIG.EASY_PALLET_PRESSURE_BONUS; s.hunter.readBonus = CONFIG.EASY_READ_BONUS; s.hunter.giveUpTime = CONFIG.EASY_CHASE_GIVE_UP; s.hunter.reaction = CONFIG.EASY_HUNTER_REACTION; s.hunter.guessChance = 0; s.hunter.baitChance = 0; } // predictable: no pallet feints either
  if (difficulty === 'medium') { s.hunter.blindSkill = 1; s.hunter.tricks = { plain: 1 }; s.hunter.baitChance = 0; s.hunter.reaction = CONFIG.MEDIUM_HUNTER_REACTION; s.hunter.guessChance = 0; } // predictable, but no debuffs
  if (tutorial) { s.tutorial = true; s.hunterAt = 0; } // tutorial.js wakes and sleeps him itself
  if (s.perks.has('pathfinder')) s.survivor.walkSpeed *= CONFIG.PATHFINDER_WALK_MULT;
  map.gens.forEach((g) => {
    const task = pickTask(s, 1);
    s.gens.push({ id: g.id, x: g.x, y: g.y, stage: 0, fixed: false, task, code: task.buggy, breaks: 0, regressing: false, regressAt: 0, runLockedUntil: 0 });
  });
  const hs = map.hatchSpots ?? [];
  s.hatch = hs.length ? { ...hs[Math.floor(rng() * hs.length)], open: false, closed: false } : null;
  return s;
}

export const hunterPresent = (s) => s.now >= (s.hunterAt ?? 0); // easy: he is not on the map for the first seconds

// level = stage + 1; an empty level falls back to all tasks (content arrives later)
export function pickTask(s, level, excludeId) {
  const atLevel = s.tasks.filter((t) => t.level === level);
  const pool = (atLevel.length ? atLevel : s.tasks).filter((t) => t.id !== excludeId);
  const fresh = pool.filter((t) => !s.usedTaskIds.has(t.id));
  // pool exhausted: reuse the least recently used task (Set keeps insertion order)
  const t = fresh.length ? fresh[Math.floor(s.rng() * fresh.length)]
    : [...s.usedTaskIds].map((id) => pool.find((t) => t.id === id)).find(Boolean)
      ?? pool[0] ?? s.tasks.find((t) => t.id === excludeId);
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

const failNoise = (s) => { s.events.push({ type: 'failBang' }); emitNoise(s, s.survivor, CONFIG.NOISE_ERROR); }; // the player hears it too, like a failed skill check

// shared exhaustion: Sprint/Light Step need it ready and start it; Adrenaline ignores it and doesn't start it
function haste(s, exhausts) {
  if (exhausts && s.exhaustLeft > 0) return;
  s.survivor.hasteUntil = Math.max(s.survivor.hasteUntil, s.now + CONFIG.PERK_HASTE_TIME);
  if (exhausts) s.exhaustLeft = CONFIG.EXHAUSTION_TIME;
}

export function applyRunResult(s, genId, r) {
  const g = s.gens.find((g) => g.id === genId);
  if (r.passed === r.total && !r.error && !r.timeout) {
    g.stage++; g.regressing = false; s.events.push({ type: 'stage' });
    if (g.stage < CONFIG.GEN_STAGES) setTask(s, g, pickTask(s, g.stage + 1, g.task.id));
    else {
      g.fixed = true;
      emitNoise(s, g, 0, Infinity, 'lastGenDoneAt'); // DBD: a finished generator lights up, the hunter sees it across the map
      const n = s.gens.filter((x) => x.fixed).length;
      if (s.hatch && !s.hatch.open && !s.hatch.closed && n >= CONFIG.HATCH_GENS) { s.hatch.open = true; s.hatch.openedAt = s.now; s.events.push({ type: 'hatchOpen' }); }
      if (!s.powered && s.gens.filter((x) => x.fixed).length >= CONFIG.GENS_REQUIRED) {
        power(s);
      }
    }
    return;
  }
  const tech = s.perks.has('technician');
  g.runLockedUntil = s.now + (tech ? CONFIG.RUN_LOCK_TECH : CONFIG.RUN_LOCK);
  if (!tech) failNoise(s);
}

export function answerQuiz(s, correct) {
  s.quiz = null;
  if (correct) s.events.push({ type: 'quizOk' }); else failNoise(s);
}

export const power = (s) => { s.powered = true; s.events.push({ type: 'powered' }); if (s.perks.has('adrenaline')) { s.survivor.hits = 0; haste(s, false); } }; // gens done or the hatch shut: Adrenaline either way

const setTask = (s, g, task) => { g.task = task; g.code = task.buggy; };

// a hit only starts the regression; the first stage is lost at the first countdown
export function breakGenerator(s, genId) {
  const g = s.gens.find((g) => g.id === genId);
  if (s.powered || g.stage < 1 || g.stage >= CONFIG.GEN_STAGES || g.regressing || g.breaks >= CONFIG.MAX_BREAKS) return;
  g.regressing = true; g.breaks++; g.regressAt = s.now + CONFIG.REGRESS_INTERVAL;
}

function regress(s, input) {
  for (const g of s.gens) {
    if (input.editorGenId === g.id) g.regressing = false; // touch
    while (g.regressing && s.now >= g.regressAt) {
      g.stage--; g.regressAt += CONFIG.REGRESS_INTERVAL;
      setTask(s, g, pickTask(s, g.stage + 1, g.task.id));
      if (g.stage === 0) g.regressing = false;
    }
  }
}

export const visibleResult = (s, r) => {
  const v = { passed: r.passed, total: r.total, error: r.error };
  if (s.perks.has('debugger')) v.firstFail = r.firstFail ?? null;
  return v;
};

function injury(s) {
  const sv = s.survivor;
  s.blood = s.blood.filter((b) => b.t > s.now - CONFIG.BLOOD_FADE);
  if (sv.hits !== 1) { s.nextMoanAt = null; return; }
  if (s.now - s.lastBloodAt >= CONFIG.BLOOD_INTERVAL - 1e-9) { s.blood.push({ x: sv.x, y: sv.y, t: s.now }); s.lastBloodAt = s.now; }
  const next = () => s.now + CONFIG.MOAN_MIN + s.rng() * (CONFIG.MOAN_MAX - CONFIG.MOAN_MIN);
  if (s.nextMoanAt === null) s.nextMoanAt = next();
  if (s.now < s.nextMoanAt) return;
  s.nextMoanAt = next();
  if (s.perks.has('ironWill') && s.exhaustLeft <= 0) return; // Iron Will: silent, but not while exhausted (DBD)
  s.events.push({ type: 'moan' });
  const inLocker = sv.locker?.phase === 'in';
  if (emitNoise(s, sv, inLocker ? 0 : CONFIG.MOAN_NOISE_ERROR, CONFIG.MOAN_NOISE_RADIUS * (inLocker ? CONFIG.LOCKER_MOAN_MULT : 1), 'lastMoanNoiseAt') && inLocker) s.noises.at(-1).lockerId = sv.locker.id; // DBD: a groan from a locker gives it away to a hunter in earshot
}

// F held with a flashlight: the hunter in the beam (range, cone, line of sight) for FLASH_BLIND_AFTER s gets blinded.
// The battery (seconds) drains while the light is on.
// the cone narrows from FLASH_HALF_ANGLE_DEG to FLASH_NARROW_HALF_ANGLE_DEG as the beam stays on him
export const flashHalf = (s) => { // ease-out, as in DBD: fast at first, slowing to the end
  const p = Math.min(1, (s.flashT ?? 0) / CONFIG.FLASH_BLIND_AFTER);
  return CONFIG.FLASH_HALF_ANGLE_DEG - (CONFIG.FLASH_HALF_ANGLE_DEG - CONFIG.FLASH_NARROW_HALF_ANGLE_DEG) * (1 - (1 - p) ** 2);
};
function flashlight(s, input, dt) {
  const sv = s.survivor, h = s.hunter, it = sv.item;
  const on = !!input.flash && it?.kind === 'flashlight' && !(sv.locker || sv.vault || sv.drop || sv.action || sv.lever || sv.jump); // DBD: hands busy (locker, vault, pallet, chest, heal, lever, hatch) = no light
  if (on !== !!sv.flashOn) s.events.push({ type: 'flash', on });
  sv.flashOn = on;
  if (on) { it.charges -= dt; if (it.charges <= 1e-6) sv.item = null; } // DBD: the battery is seconds of light, spent while it is on
  const am = Math.hypot(input.aim?.x, input.aim?.y);
  const dir = sv.aim = am > 1e-6 ? { x: input.aim.x / am, y: input.aim.y / am } : sv.dir; // cursor aim, else facing
  const d = Math.hypot(h.x - sv.x, h.y - sv.y);
  const f = h.face ?? h.dir;
  const lit = on && hunterPresent(s) && d <= CONFIG.FLASH_RANGE && // chain: also while he is blind
    (d < 1e-9 || (((h.x - sv.x) * dir.x + (h.y - sv.y) * dir.y) / d >= Math.cos(flashHalf(s) * Math.PI / 180) &&
      ((sv.x - h.x) * f.x + (sv.y - h.y) * f.y) / d >= Math.cos(CONFIG.FLASH_FACE_HALF_ANGLE_DEG * Math.PI / 180))) && hasLineOfSight(s.map, sv, h); // in the beam and looking at you: his face
  s.flashLit = lit;
  if (!lit) { s.flashLitFor = 0; s.flashT = Math.max(0, s.flashT - CONFIG.FLASH_DECAY * dt); return; } // slipped off: progress fades slowly
  s.flashLitFor = (s.flashLitFor ?? 0) + dt; // the beam on his face without a break
  if (s.flashLitFor >= CONFIG.LOOK_AWAY_REACTION[h.blindSkill ?? 2] - 1e-9 && !(h.vault || h.breaking || h.breakUntil !== null || s.now < h.stunUntil)) h.lookAwayUntil = s.now + CONFIG.LOOK_AWAY_TIME; // he turns his face from the light once he reacts, unless his head is locked
  s.flashT += dt;
  if (s.flashT >= CONFIG.FLASH_BLIND_AFTER - 1e-6) {
    s.flashT = 0; sv.flashBurstUntil = s.now + CONFIG.FLASH_BURST_TIME; blindHunter(h, s.map, sv, s.now, s.now + CONFIG.FLASH_BLIND_TIME[it.rarity ?? 0], s.rng); s.events.push({ type: 'blind' });
  }
}

// first line where task.buggy differs from task.solution (1-based), null if identical
// a task may name its line when the fix rewrites more than the bug (first diff would point too early)
export function buggyLine(task) {
  if (task.bugLine) return task.bugLine;
  const a = task.buggy.split('\n'), b = task.solution.split('\n');
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) return i + 1;
  return null;
}

// toolbox text: the line and bug kind, plus the explanation once `full`
export function toolText(task, full) {
  return `Інструменти: помилка в рядку ${buggyLine(task)} (${task.bugKind})${full ? `: ${task.bugHint}` : ""}`;
}

export const reviewText = (task, prev) => `Розбір${prev ? " попередньої задачі" : ""}: ${task.bugKind}. ${task.bugHint}`;

export function useToolbox(s, task) {
  const sv = s.survivor, it = sv.item;
  if (it?.kind !== 'toolbox') return null;
  const line = buggyLine(task);
  if (line === null) return null;
  if (s.hintedTasks.has(task.id)) return line; // re-showing a hint already paid for is free
  s.hintedTasks.add(task.id);
  if (--it.charges <= 0) sv.item = null;
  s.events.push({ type: 'toolbox' });
  return line;
}

// Тихо й швидко: one loud action (fast vault, fast locker in/out) is silent, once per QUIET_VAULT_COOLDOWN
function hush(s) {
  if (!s.perks.has('quietVault') || s.now - s.quietVaultAt < CONFIG.QUIET_VAULT_COOLDOWN) return false;
  s.quietVaultAt = s.now; return true;
}

export function step(s, input, dt) {
  if (s.status !== 'playing') return;
  s.now += dt;
  updateDrop(s);
  const J = s.survivor, hz = s.hatch;
  if (!J.jump && hz?.open && input.interact && !J.eHeld && !J.locker && !J.vault && !J.drop && Math.hypot(hz.x - J.x, hz.y - J.y) <= CONFIG.CHEST_REACH) {
    J.jump = { start: s.now, until: s.now + CONFIG.HATCH_JUMP_TIME, from: { x: J.x, y: J.y } }; J.action = null; s.events.push({ type: 'hatchJump' });
  }
  if (J.jump) input = { dx: 0, dy: 0, run: false, vault: false, interact: false, editorGenId: null }; // in the air: no control
  const K = s.survivor.locker, done = updateLocker(s.survivor, input, s.map, s.now) ?? (s.survivor.locker ? null : updateAction(s.survivor, input, s, s.now));
  if (s.survivor.action?.kind === 'heal') input = { ...input, dx: 0, dy: 0, run: false, vault: false }; // healing roots you
  const prevVault = s.survivor.vault, wasRunning = s.survivor.running, L = s.survivor.locker;
  const k = L ?? K; // climbing out leaves no locker behind
  if (done) s.events.push({ type: done, kind: !k?.fast ? 'slow' : k.quiet ? 'quiet' : 'fast' });
  if (L?.fast && L.start === s.now) L.quiet = hush(s);
  if (L?.fast && L.start === s.now && !L.quiet && emitNoise(s, s.survivor, 0, Infinity, 'lastLockerNoiseAt') && L.phase === 'enter') s.noises.at(-1).lockerId = L.id; // loud: the exact spot, like a fast vault; out: no locker to open
  if (input.vault && !L && !s.survivor.vault && !s.survivor.drop && dropPallet(s)) input = { ...input, vault: false }; // a standing pallet wins over a window
  levers(s, input, dt);
  if (s.survivor.flashOn) input = { ...input, run: false }; // the light in hand: walk only
  updateSurvivor(s.survivor, input, s.map, s.windows, s.now, dt, palletKey(s.hunter.breaking));
  if (J.jump) { const k = Math.min(1, (s.now - J.jump.start) / CONFIG.HATCH_JUMP_TIME); J.x = J.jump.from.x + (hz.x - J.jump.from.x) * k; J.y = J.jump.from.y + (hz.y - J.jump.from.y) * k; J.spd = J.vx = J.vy = 0; }
  updateScratches(s, dt);
  if (!s.survivor.running) s.exhaustLeft = Math.max(0, s.exhaustLeft - dt); // frozen while running
  if (s.survivor.running) emitNoise(s, s.survivor, CONFIG.RUN_NOISE_ERROR, CONFIG.RUN_NOISE_RADIUS);
  if (s.survivor.running && !wasRunning && s.perks.has('sprint')) haste(s, true);
  if (prevVault?.kind === 'fast' && !s.survivor.vault && s.perks.has('lightStep')) haste(s, true);
  const v = s.survivor.vault;
  const quiet = v && v.start === s.now && v.kind === 'fast' && hush(s);
  if (v && v.start === s.now) s.events.push(quiet ? { type: 'vault', kind: v.kind, quiet } : { type: 'vault', kind: v.kind });
  if (v && v.start === s.now && !quiet) {
    if (v.kind === 'fast') { emitNoise(s, v.to, 0, Infinity, 'lastFastVaultAt'); } // loud: the hunter learns the exact spot, on the far side (author: heard a vault = he is over there now)
    else if (v.kind === 'medium') emitNoise(s, v.to, CONFIG.VAULT_NOISE_ERROR, CONFIG.VAULT_NOISE_RADIUS, 'lastVaultNoiseAt');
  }

  if (input.editorGenId != null && !s.tutorial && !s.quiz && s.questions.length && s.rng() < CONFIG.QUIZ_CHANCE_PER_SEC * dt) {
    s.quiz = { question: s.questions[Math.floor(s.rng() * s.questions.length)], until: s.now + CONFIG.QUIZ_TIME + (s.perks.has('codeReview') ? CONFIG.QUIZ_EXTRA_TIME : 0) };
  }
  if (s.quiz && s.now >= s.quiz.until) answerQuiz(s, false);

  injury(s);
  const hd = Math.hypot(s.survivor.x - s.hunter.x, s.survivor.y - s.hunter.y);
  s.spineChill = hunterPresent(s) && s.perks.has('spineChill') && hd <= CONFIG.SPINE_RADIUS &&
    (hd < 1e-9 || ((s.survivor.x - s.hunter.x) * s.hunter.face.x + (s.survivor.y - s.hunter.y) * s.hunter.face.y) / hd >= Math.cos(CONFIG.SPINE_HALF_ANGLE_DEG * Math.PI / 180));
  flashlight(s, input, dt);
  regress(s, input);
  teammates(s, input, dt);
  if (hunterPresent(s)) hunterTurn(s, dt); else s.noises = []; // noises made before he appears are not remembered

  const sv = s.survivor;
  if (s.status === 'playing' && hunterPresent(s) && sv.locker && sv.locker.phase === 'enter' && !s.hunter.opening?.until && Math.hypot(sv.x - s.hunter.x, sv.y - s.hunter.y) <= CONFIG.ATTACK_HIT_RANGE) grab(s); // caught climbing in; climbing out he can only hit; busy opening a locker he does nothing (DBD)
  if (s.status === 'playing' && sv.jump && s.now >= sv.jump.until - 1e-9) s.status = 'won';
  if (s.status === 'playing' && s.map.tiles[Math.floor(sv.y)]?.[Math.floor(sv.x)] === '=') s.status = 'won';
  if (s.status === 'playing' && !s.tutorial && s.collapseUntil !== null && s.now >= s.collapseUntil - 1e-9) s.status = 'lost';
}

// E held still at a powered gate's lever opens it; the first open gate starts the End Game Collapse
function levers(s, input, dt) {
  const sv = s.survivor;
  for (const q of s.gates) if (q.slideStart != null && !q.open) { // the leaves part from the middle: its tile is free once the gap is 1 tile wide
    const k = (s.now - q.slideStart) / CONFIG.GATE_SLIDE_TIME;
    if (k >= 1 / q.tiles.length - 1e-9) { const [x, y] = q.tiles[Math.floor(q.tiles.length / 2)]; s.map.tiles[y][x] = '.'; }
    if (k >= 1 - 1e-9) { q.open = true; for (const [x, y] of q.tiles) s.map.tiles[y][x] = '.'; }
  }
  if (!input.interact) sv.leverStop = false; // let go of E after a hit: the next press works again
  const g = s.powered && input.interact && !sv.leverStop && !input.dx && !input.dy && !sv.vault && !sv.drop && !sv.locker && !sv.action &&
    s.gates.find((q) => q.slideStart == null && q.lever && Math.hypot(q.lever.x - sv.x, q.lever.y - sv.y) <= CONFIG.CHEST_REACH);
  sv.lever = g ? g.id : null;
  if (!g || (g.progress += dt) < CONFIG.GATE_OPEN_TIME - 1e-6) return;
  g.slideStart = s.now; sv.lever = null;
  s.events.push({ type: 'gateOpen' }, { type: 'gateSlide' });
  emitNoise(s, g.lever, 0, Infinity, 'lastGateNoiseAt'); // a loud siren: the hunter hears the exact spot
  if (!s.tutorial) s.collapseUntil ??= s.now + CONFIG.ENDGAME_TIME;
}

const grab = (s) => { if (s.tutorial) return; s.events.push({ type: 'grab' }); s.status = 'lost'; }; // DBD grab: lost whatever the health

function hunterTurn(s, dt) {
  const world = { lit: !!s.flashLit && s.flashT >= CONFIG.FLASH_LUNGE_AT * CONFIG.FLASH_BLIND_AFTER, map: s.map, survivor: s.survivor, gens: s.gens, noises: s.noises, powered: s.powered, gates: s.gates, hatch: s.hatch, blood: s.blood, scratches: s.scratches, windowLocked: (key) => isLockedForSurvivor(s.windows, key, s.now) };
  const hadLunge = !!s.hunter.lunge;
  const hev = updateHunter(s.hunter, world, s.now, dt, s.rng);
  if (checkLinger(s)) s.hunter.bloody = false; // his lunge carried him into a pallet landing this tick: the stun comes first, no blow
  for (const e of s.hunter.stunUntil > s.now ? hev.filter((e) => e.type !== 'hit' && e.type !== 'miss') : hev) {
    if (e.type === 'miss') s.events.push({ type: e.bump ? 'bump' : 'miss', swing: e.swing });
    if (e.type === 'hit') { s.hitsTaken++; s.events.push({ type: e.viaWindow ? 'hitWindow' : 'hit', swing: e.swing }); s.hitFx = { x: s.survivor.x, y: s.survivor.y, t: s.now, viaWindow: !!e.viaWindow }; s.survivor.leverStop = true; if (hitSurvivor(s.survivor, s.now) === 'down' && !s.survivor.jump) { if (s.tutorial) s.survivor.hits = 1; else s.status = 'lost'; } } // a hit lets go of the lever // the jump has begun: he gets away anyway
    else if (e.type === 'break') breakGenerator(s, e.genId);
    else if (e.type === 'lockerCreak') s.events.push(e);
    else if (e.type === 'hatchClose' && s.hatch?.open) { // DBD: a shut hatch powers the gates and starts the collapse at once
      Object.assign(s.hatch, { open: false, closed: true }); s.events.push(e);
      if (!s.powered) power(s);
      s.collapseUntil ??= s.now + CONFIG.ENDGAME_TIME;
    }
    else if (e.type === 'lockerOpen' && s.survivor.locker?.id === e.lockerId) grab(s);
    else if (e.type === 'palletBreak') { s.map.tiles[Math.floor(e.y)][Math.floor(e.x)] = '.'; s.events.push({ type: 'palletBreak' }); s.breakFx = { x: e.x, y: e.y, t: s.now }; }
  }
  const b = s.hunter.breaking, N = CONFIG.PALLET_BREAK_KICKS; // breaking: a kick sound on each strike
  if (b) { const k = Math.min(N - 1, Math.floor((s.now - b.until + CONFIG.PALLET_BREAK_TIME) / (CONFIG.PALLET_BREAK_TIME / N) + 1e-9)); if (k > (b.kicks ?? -1)) { b.kicks = k; s.events.push({ type: 'palletKick' }); } }
  if (!hadLunge && s.hunter.lunge) s.events.push({ type: 'swing' });
  s.noises = s.noises.filter((n) => n.t > s.now - NOISE_KEEP);
}

// A finished run only counts while its generator is still the open one in a running match.

// invisible teammates: every TEAM_STAGE_TIME s of chase fixes one stage somewhere (never the final one, never the open editor)
function teammates(s, input, dt) {
  if (s.hunter.state !== 'chase') return;
  s.teamChase += dt;
  if (s.teamChase < CONFIG.TEAM_STAGE_TIME) return;
  s.teamChase -= CONFIG.TEAM_STAGE_TIME;
  const c = s.powered ? [] : s.gens.filter((g) => g.stage < CONFIG.GEN_STAGES - 1 && g.id !== input.editorGenId);
  if (!c.length) return;
  const g = c[Math.floor(s.rng() * c.length)];
  g.stage++; g.regressing = false; setTask(s, g, pickTask(s, g.stage + 1, g.task.id));
  s.teamAt = s.now; s.events.push({ type: 'teamStage', genId: g.id });
}
