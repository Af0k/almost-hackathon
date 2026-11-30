import { CONFIG } from './config.js';
import { canWalk, findPath, hasLineOfSight, isHoriz, isSolid, moveWithCollision } from './map.js';

const BREAK_TIME = 1.8, LOOK_INVESTIGATE = 4;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const isFloor = (map, x, y) => !isSolid(map, x, y) && !'WD'.includes(map.tiles[y][x]);
const centre = (x, y) => ({ x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 });

export const createHunter = (spawn) => ({
  x: spawn.x, y: spawn.y, vx: 0, vy: 0, pvx: 0, pvy: 0, state: 'patrol', target: null, path: null, lastSeen: null, lastSeenAt: -Infinity,
  stateUntil: null, recoverUntil: 0, lunge: null, swingVault: null, lastSeenDir: null, search: null, vault: null, knownGens: new Set(),
  dir: { x: 1, y: 0 }, stride: 0, noiseT: -Infinity, bloodT: -Infinity, lastGen: null, breakUntil: null, blindUntil: -Infinity, stunUntil: -Infinity, breaking: null, blindSkill: 2, recoverStart: -Infinity, bloody: false, respectSince: null, palletRoll: null, hops: {},
  face: { x: 1, y: 0 }, trick: null,
});

// where to run while he sees the survivor: the landing of a vault, else up to INTERCEPT_LEAD s ahead, clipped to walkable floor
// medium/hard use the whole lunge at a vault only (author: a runner's course read on made him swing where I turned away):
// would a lunge started now meet the survivor along his vault, the way bending round corners?
// how far a lunge started now has run after t s: the ramp from his speed to LUNGE_SPEED, then flat out
const lungeCovered = (h) => { const V = CONFIG.LUNGE_SPEED, Rt = CONFIG.LUNGE_RAMP_TIME, v0 = Math.min(V, Math.hypot(h.pvx ?? 0, h.pvy ?? 0));
  return (t) => t < Rt ? v0 * t + (V - v0) * t * t / (2 * Rt) : v0 * Rt + (V - v0) * Rt / 2 + V * (t - Rt); };
// where a vaulting survivor is at time u
function vaultAt(v, u) {
  const sill = v.sill ?? v.from, sAt = v.sillAt ?? v.start; if (u >= v.until) return v.to; const [a, b, k] = u < sAt ? [v.from, sill, (u - v.start) / (sAt - v.start)] : [sill, v.to, (u - sAt) / (v.until - sAt)];
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}

// medium/hard at a window (author: better lunges into the window, the hit with the last of the reach, not from inside): he swings once
// the tip of a lunge started now meets the survivor while he is still in the window, the blade straight at him and the way clear up to
// where the blow lands (else it knocks on the frame). Asked every tick, it fires at the farthest such start
function windowLunge(h, v, map, now) {
  const covered = lungeCovered(h), reach = (CONFIG.ATTACK_HIT_RANGE + CONFIG.WINDOW_REACH) * 0.9;
  for (let t = 0.05; t <= CONFIG.LUNGE_TIME + 1e-9 && now + t < v.until; t += 0.05) {
    const p = vaultAt(v, now + t), d = dist(h, p);
    if (d - reach > covered(t)) continue;
    const k = Math.max(0, d - reach) / (d || 1), q = { x: h.x + (p.x - h.x) * k, y: h.y + (p.y - h.y) * k };
    if (hasLineOfSight(map, h, p) && canWalk(map, h, q, CONFIG.ENTITY_RADIUS)) return true;
  }
  return false;
}

function lungeReaches(h, s, map, now) {
  const covered = lungeCovered(h);
  const at = (t) => { const v = s.vault?.to && s.vault; return v ? vaultAt(v, now + t) : s; };
  const v = s.vault?.to && s.vault, goal = v ? v.to : s; // vaulting: the way to where he lands; the part of the vault before the sill is past is not his to hit yet
  const way = canWalk(map, h, goal, CONFIG.ENTITY_RADIUS) ? 0 : (findPath(map, h, goal, (x, y) => 'WDP'.includes(map.tiles[y][x]))?.length ?? Infinity) - dist(h, goal); // round a corner: the extra of the way over the straight line; never through a window or pallet
  for (let t = 0.05; t <= CONFIG.LUNGE_TIME + 1e-9; t += 0.05) { if (v && now + t < (v.sillAt ?? v.start) + (v.until - (v.sillAt ?? v.start)) * 0.35) continue; const p = at(t); if ((way === 0 ? canWalk(map, h, p, CONFIG.ENTITY_RADIUS) : true) && dist(h, p) + Math.max(0, way) <= covered(t) + CONFIG.ATTACK_HIT_RANGE * 0.8) return true; }
  return false;
}

export function aimPoint(h, s, map) {
  if (s.vault?.to) return s.vault.to; // some test fixtures fake a vault without a landing
  const lead = Math.min(CONFIG.INTERCEPT_LEAD, dist(h, s) / CONFIG.HUNTER_SPEED);
  const dx = (s.vx ?? 0) * lead, dy = (s.vy ?? 0) * lead, n = Math.ceil(Math.hypot(dx, dy) / 0.25);
  let p = { x: s.x, y: s.y };
  for (let i = 1; i <= n; i++) {
    const q = { x: s.x + dx * i / n, y: s.y + dy * i / n };
    if (!canWalk(map, s, q, CONFIG.ENTITY_RADIUS)) break;
    p = q;
  }
  return p;
}

// the survivor runs at window/pallet q (course within deg), from the side whose crossing leads away from the hunter, with a straight way to it
function headsFor(h, s, q, map, deg) {
  const m = Math.hypot(s.vx ?? 0, s.vy ?? 0), d = dist(q, s);
  if (m < 0.1 || ((q.x - s.x) * s.vx + (q.y - s.y) * s.vy) / (m * d) < Math.cos(deg * Math.PI / 180)) return false;
  const k = isHoriz(map, q.x | 0, q.y | 0) ? 'x' : 'y', side = Math.sign(s[k] - q[k]);
  return !!side && Math.sign(h[k] - q[k]) !== -side && canWalk(map, s, { ...q, [k]: q[k] + side }, CONFIG.ENTITY_RADIUS);
}

// in the open he comes in from the side of the nearest window/standing pallet the survivor is making for, cutting him off from it
function cutOff(h, s, a, map, d) {
  const R = [...map.windows, ...map.pallets].filter((q) => map.tiles[q.y | 0][q.x | 0] !== 'D' && dist(q, s) >= 2 && dist(q, s) <= CONFIG.CUT_RADIUS && headsFor(h, s, q, map, CONFIG.CUT_HEADING_DEG))
    .sort((p, q) => dist(p, s) - dist(q, s)).find((q) => reachable(map, h, q));
  if (!R) return a;
  const k = Math.min(CONFIG.CUT_OFFSET, dist(a, R) / 2, d - CONFIG.LUNGE_RANGE) / (dist(a, R) || 1), b = { x: a.x + (R.x - a.x) * k, y: a.y + (R.y - a.y) * k };
  return canWalk(map, s, b, CONFIG.ENTITY_RADIUS) ? b : a;
}

// the window 50/50 (author, medium/hard): the survivor by a window, a wall between them. Two ways for him: rush round to the survivor,
// or intercept at the landing on the far side. Neither clearly shorter: it is milliseconds, no time to read (author): he commits at once,
// to what the survivor is doing (as seen HUNTER_REACTION ago) or, if he stands, a 50/50 guess, and keeps it till the survivor vaults or leaves. Returns a goal or null
function windowGame(h, s, map, now, rng, locked = () => false, real = s) {
  const c = h.wg, cw = c && map.windows.find((q) => q.key === c.key);
  if (c && (now - c.at > CONFIG.WG_COMMIT || dist(cw, s) > CONFIG.WG_NEAR + 1.5)) h.wg = null; // the play is over: he is off it, or long enough
  else if (c?.fake) { // the fake: a step or two round to him, the light along it; he vaults: at once (planned, no reaction) round to the landing; he holds: a real rush
    const v = real.vault ?? s.vault; // he waits for the vault he baited: no reaction to it
    if (v) { h.flick = { a: ang(h.face ?? h.dir), t: now, dur: CONFIG.FLICK_TIME * 1.5 }; c.fake = null; c.to = v.to ?? null; return c.to; }
    if (now >= c.fake.until) { c.fake = null; return null; }
    return c.fake.goal;
  } else if (c) { // committed: one way, no second thoughts
    const v = Math.hypot(s.vx ?? 0, s.vy ?? 0), coming = v > 0.5 && ((cw.x - s.x) * (s.vx ?? 0) + (cw.y - s.y) * (s.vy ?? 0)) / (v * (dist(cw, s) || 1)) > Math.SQRT1_2;
    if (s.vault || (c.to && dist(h, c.to) < 0.6 && !coming)) c.to = null; // he vaulted after all, or nobody is coming to the landing: just go for him
    return c.to;
  }
  const w = !s.vault && map.windows.find((q) => dist(q, s) <= CONFIG.WG_NEAR && !locked(q.key)); // a blocked window is no option: no 50/50 there
  if (!w) return null;
  const k = isHoriz(map, w.x | 0, w.y | 0) ? 'x' : 'y', side = Math.sign(s[k] - w[k]);
  if (!side) return null;
  const L = { x: w.x, y: w.y, [k]: w[k] - side }, blk = (x, y) => x === (w.x | 0) && y === (w.y | 0); // never through the window itself
  const pS = findPath(map, h, s, blk, hunterCost(map)), pL = findPath(map, h, L, blk, hunterCost(map));
  if (!pS || !pL || Math.abs(pS.length - pL.length) > CONFIG.WG_MARGIN) return null; // one way is clearly shorter: no 50/50 here
  const v = Math.hypot(s.vx ?? 0, s.vy ?? 0), toW = v > 0.5 && ((w.x - s.x) * (s.vx ?? 0) + (w.y - s.y) * (s.vy ?? 0)) / (v * (dist(w, s) || 1)) > Math.SQRT1_2;
  if (catches(h, s, w, map, vaultSafe(s, w), WINDOW_HIT(), rng)) { h.wg = { key: w.key, at: now, to: null }; return null; } // he gets him before the vault is over: rush
  let P = { ...L, [k]: w[k] - side * (1 + CONFIG.WG_SPOT) }; // the movement is pre-fired, not the blow (author): a spot lunge range off the landing; the swing comes when he sees him land
  if (!canWalk(map, L, P, CONFIG.ENTITY_RADIUS)) P = L;
  const r = rng();
  if (!toW && v <= 0.5 && r >= 1 - CONFIG.WG_FAKE_CHANCE) { // a fake (author, drawing T): show the rush, meet the vault
    const q = pS[0], m = dist(h, q), g = m > CONFIG.WG_FAKE_STEP ? { x: h.x + (q.x - h.x) * CONFIG.WG_FAKE_STEP / m, y: h.y + (q.y - h.y) * CONFIG.WG_FAKE_STEP / m } : q; // a step that way, no more
    h.wg = { key: w.key, at: now, to: null, fake: { goal: g, look: pS[Math.min(2, pS.length - 1)], until: now + CONFIG.WG_FAKE_TIME } };
    return g;
  }
  h.wg = { key: w.key, at: now, to: toW || (v <= 0.5 && r < CONFIG.WG_INTERCEPT_CHANCE) ? P : null };
  return h.wg.to;
}

// by a window (author, medium/hard): he closes in from the side the survivor has room to run to, so the window or a dead corner
// is all that is left to him (over a T bar the survivor just slips down). The open side: the free runs from him in 8 directions, summed.
// He keeps off the closed side near the survivor (lunge range), if the way round is not too long.
// Once there, or the play is off (no window by him), he goes for the survivor himself. Returns a goal or null; h.press.zone: tiles to keep off
function press(h, s, map, locked = () => false) {
  const w = map.windows.find((q) => dist(q, s) <= CONFIG.WG_NEAR && !locked(q.key));
  if (!w) return (h.press = null);
  if (h.press?.key === w.key && h.press.done) return null;
  let ox = 0, oy = 0;
  for (let i = 0; i < 8; i++) {
    const ux = Math.cos(i * Math.PI / 4), uy = Math.sin(i * Math.PI / 4); let f = 0;
    for (let t = 0.25; t <= CONFIG.PRESS_LOOK && canWalk(map, s, { x: s.x + ux * t, y: s.y + uy * t }, CONFIG.ENTITY_RADIUS); t += 0.25) f = t;
    ox += ux * f; oy += uy * f;
  }
  const m = Math.hypot(ox, oy);
  if (m < 1e-6) return null;
  let P = s;
  for (let t = 0.25; t <= CONFIG.PRESS_DIST; t += 0.25) { const q = { x: s.x + ox / m * t, y: s.y + oy / m * t }; if (!canWalk(map, s, q, CONFIG.ENTITY_RADIUS)) break; P = q; }
  const zone = new Set(), r = CONFIG.LUNGE_RANGE + 0.5;
  for (let y = Math.floor(s.y - r); y <= s.y + r; y++) for (let x = Math.floor(s.x - r); x <= s.x + r; x++) {
    const cx = x + 0.5 - s.x, cy = y + 0.5 - s.y;
    if (Math.hypot(cx, cy) <= r && cx * ox + cy * oy < 0 && !(x === Math.floor(h.x) && y === Math.floor(h.y))) zone.add(`${x},${y}`);
  }
  const pZ = findPath(map, h, P, (x, y) => zone.has(`${x},${y}`)), p0 = findPath(map, h, P);
  h.press = { key: w.key, done: dist(h, P) < 0.7, zone: pZ && p0 && pZ.length - p0.length <= CONFIG.PRESS_DETOUR ? zone : null };
  return h.press.done ? null : P;
}

// hard: a survivor running straight at a near window may get a guess, once per run-up: he goes round to the landing at once.
// The survivor turning or stopping proves him wrong: he keeps on for HUNTER_READ_DELAY, then drops it
function guessVault(h, s, map, now, rng) {
  const g = h.guess;
  if (g) {
    if (headsFor(h, s, g.w, map, CONFIG.GUESS_VAULT_DEG)) g.wrongAt = null;
    else if (now - (g.wrongAt ??= now) >= CONFIG.HUNTER_READ_DELAY) return (h.guess = null);
    return g.to;
  }
  const w = map.windows.find((q) => dist(q, s) <= CONFIG.GUESS_VAULT_RANGE && headsFor(h, s, q, map, CONFIG.GUESS_VAULT_DEG));
  if (!w) return (h.guessKey = null);
  if (h.guessKey === w.key) return null;
  h.guessKey = w.key;
  if (catches(h, s, w, map, vaultSafe(s, w), WINDOW_HIT(), rng)) return null; // he won't make the window in time: no guessing, run him down
  if (rng() >= (h.guessChance ?? CONFIG.GUESS_VAULT_CHANCE)) return null;
  const k = isHoriz(map, w.x | 0, w.y | 0) ? 'x' : 'y';
  h.guess = { w, to: { x: w.x, y: w.y, [k]: w[k] - Math.sign(s[k] - w[k]) }, wrongAt: null };
  return h.guess.to;
}

export function canSee(h, s, map) {
  if (s.locker?.phase === 'in') return false;
  const d = dist(h, s);
  if (d > CONFIG.VIEW_RANGE) return false;
  if (d > 1e-9 && ((s.x - h.x) * h.face.x + (s.y - h.y) * h.face.y) / d < Math.cos((CONFIG.VIEW_CONE_DEG / 2) * Math.PI / 180)) return false;
  return hasLineOfSight(map, h, s);
}

// A generator tile is solid, so test sight to a point just outside it, on the hunter's side.
function seesGen(h, g, map) {
  const d = dist(h, g);
  if (d > CONFIG.VIEW_RANGE) return false;
  if (d <= 0.55) return true;
  const k = 0.55 / d;
  return hasLineOfSight(map, h, { x: g.x + (h.x - g.x) * k, y: g.y + (h.y - g.y) * k });
}

// extra path cost (in tiles) of a vault or pallet break: he walks around when that is shorter
// chase: a vault also costs HUNTER_VAULT_AVOID tiles (author: while he climbs the survivor runs to the next tile; he vaults only when the way round is far longer)
export const hunterCost = (map, chase = false) => (x, y) => {
  const c = map.tiles[y][x];
  return (c === 'W' ? CONFIG.VAULT_TIME_HUNTER : c === 'D' ? CONFIG.PALLET_BREAK_TIME : 0) * CONFIG.HUNTER_SPEED + (chase && c === 'W' ? CONFIG.HUNTER_VAULT_AVOID : 0);
};

// Walks toward goal along a fresh weighted path each tick. Returns 'arrived' | 'moving' | 'nopath'.
function advance(h, map, goal, now, dt, speed, blocked) {
  const slow = now < h.recoverUntil; // wiping the weapon: walk only, no interaction at all, blind or not
  const cost = hunterCost(map, h.state === 'chase');
  let path = findPath(map, h, goal, blocked, cost);
  if (!path) return 'nopath';
  if (h.state === 'chase' && h.via && dist(h, h.via) > 0.5 && !path.some((q) => q.x === h.via.x && q.y === h.via.y)) { // the way flipped round the other side: he keeps the side he took (author: a human commits), unless the other is clearly shorter
    const p1 = findPath(map, h, h.via, blocked, cost), back = new Set(p1?.slice(0, -1).map((q) => `${Math.floor(q.x)},${Math.floor(q.y)}`).concat(`${Math.floor(h.x)},${Math.floor(h.y)}`)), p2 = p1 && findPath(map, h.via, goal, (x, y) => back.has(`${x},${y}`) || !!blocked?.(x, y), cost); // his side is the way through the tile he took: an equal way a row over is no flip (author: it flickered between equal ways; shutting the new way's start left only the far side); on from it, not back the way he came
    const old = p1 && p2 && [...p1, ...p2], price = (p) => p.reduce((n, q) => n + 1 + cost(Math.floor(q.x), Math.floor(q.y)), 0); // a vault costs him more than its tiles
    if (old && price(old) <= price(path) + (now < (h.doubleBackUntil ?? -Infinity) || now - (h.routeAt ?? -Infinity) < CONFIG.ROUTE_HOLD ? Infinity : CONFIG.ROUTE_MARGIN)) path = old;
    else h.routeAt = now; // he switched sides: that holds a while // just after a double-back no turning back at all (author: too many double-backs)
  }
  h.via = h.state === 'chase' && path.length > 2 ? path[Math.min(CONFIG.ROUTE_VIA, path.length - 1)] : null;
  const wd = (q) => 'WD'.includes(map.tiles[Math.floor(q.y)][Math.floor(q.x)]);
  if (slow && path.length && wd(path[0]) && !(path.length === 1 && dist(goal, path[0]) < 0.51)) path = walkRound(h, map, goal, now, speed, blocked, path) ?? path;
  h.path = path;
  if (path.length && map.tiles[Math.floor(path[0].y)][Math.floor(path[0].x)] === 'W') {
    if (path.length === 1 && dist(goal, path[0]) < 0.51) return 'arrived'; // goal is the window tile: stand beside it
    if (slow) return 'moving';
    // land on the far side of the window, mirrored from our tile: path[1] may be missing or be the window itself
    const c = centre(h.x, h.y), w = path[0];
    h.vault = { from: { x: h.x, y: h.y }, to: { x: 2 * w.x - c.x, y: 2 * w.y - c.y }, start: now, until: now + CONFIG.VAULT_TIME_HUNTER };
    return 'moving';
  }
  if (path.length && map.tiles[Math.floor(path[0].y)][Math.floor(path[0].x)] === 'D') {
    if (slow) return 'moving'; // dropped pallet in the way: stand and break it
    h.breaking = { x: path[0].x, y: path[0].y, until: now + CONFIG.PALLET_BREAK_TIME };
    return 'moving';
  }
  let t = path.length ? path[0] : goal;
  for (let i = 0; i < Math.min(CONFIG.PATH_LOOKAHEAD, path.length); i++) { // cut corners only where a body fits
    if ('WD'.includes(map.tiles[Math.floor(path[i].y)][Math.floor(path[i].x)])) break;
    if (canWalk(map, h, path[i], CONFIG.ENTITY_RADIUS)) t = path[i];
  }
  const d = dist(h, t);
  if (!path.length && d < 0.1) return 'arrived';
  stepToward(h, map, t, speed, dt);
  return 'moving';
}

// wiping the weapon with a window/pallet next on the path: a way round on foot if it beats waiting there and acting (DBD), else null
function walkRound(h, map, goal, now, speed, blocked, path) {
  const round = findPath(map, h, goal, (x, y) => 'WD'.includes(map.tiles[y][x]) || !!blocked?.(x, y));
  if (!round) return null;
  const V = CONFIG.HUNTER_SPEED * (h.speedMult ?? 1), left = h.recoverUntil - now, slowWay = speed * left;
  const walk = round.length <= slowWay ? round.length / speed : left + (round.length - slowWay) / V;
  const act = map.tiles[Math.floor(path[0].y)][Math.floor(path[0].x)] === 'W' ? CONFIG.VAULT_TIME_HUNTER : CONFIG.PALLET_BREAK_TIME;
  const wait = Math.max(left, dist(h, path[0]) / speed) + act + (path.length - 1) / V;
  return walk < wait ? round : null;
}

// the standing pallet the survivor could drop on him (DBD): one pressure roll per encounter; null if he may rush it
// medium/hard (author: he must judge whether you make the window, with some accuracy; the same for pallets; mind the hitboxes and the hit
// through the window or pallet): would his blow land on the survivor at q before he is safe (over the window, the pallet down)? He runs in
// till a lunge from chase speed reaches q with its tip plus `reach`, then lunges. His own time read off by up to CATCH_ERR, like a human's
function catches(h, s, q, map, safeAfter, reach, rng) {
  if ((h.blindSkill ?? 2) < 1) return false;
  const way = findPath(map, h, q, undefined, hunterCost(map));
  if (!way) return false;
  const cov = lungeCovered({ pvx: CONFIG.HUNTER_SPEED, pvy: 0 }), gap = Math.max(0, way.length - reach), full = cov(CONFIG.LUNGE_TIME);
  let tHit = (Math.max(0, gap - full)) / CONFIG.HUNTER_SPEED + CONFIG.LUNGE_TIME;
  if (gap <= full) for (let t = 0; t <= CONFIG.LUNGE_TIME + 1e-9; t += 0.05) if (cov(t) >= gap) { tHit = t; break; }
  return tHit * (1 + (rng() * 2 - 1) * CONFIG.CATCH_ERR) < dist(s, q) / CONFIG.SURVIVOR_SPEED + safeAfter;
}
const WINDOW_HIT = () => CONFIG.ATTACK_HIT_RANGE + CONFIG.WINDOW_REACH; // a blow over the sill while he vaults
// the survivor's best vault as a human reads it (author: fast or medium; he can step back for a run-up): fast needs VAULT_FAST_RUNUP run straight at the window
export function vaultSafe(s, w) {
  const d = dist(s, w), v = Math.hypot(s.vx ?? 0, s.vy ?? 0), R = CONFIG.VAULT_FAST_RUNUP, V = CONFIG.SURVIVOR_SPEED, turn = CONFIG.SURVIVOR_STOP_TIME + CONFIG.SURVIVOR_ACCEL_TIME / 2;
  const at = v > 0.1 && ((w.x - s.x) * s.vx + (w.y - s.y) * s.vy) / (v * (d || 1)) >= Math.cos(CONFIG.VAULT_FAST_ANGLE_DEG * Math.PI / 180);
  if (s.running && at && (s.runup ?? 0) + d >= R) return CONFIG.VAULT_TIME_FAST;
  const back = Math.max(0, R - d), away = v > 0.1 && !at; // short of a run-up: out and back again; running off already is the way out
  const later = 2 * back / V + (away ? turn : turn + (back > 0 && at ? turn : 0)) + CONFIG.VAULT_TIME_FAST; // a heading-in survivor turns twice to step back
  return Math.min(CONFIG.VAULT_TIME_MEDIUM, later);
}

function livePallet(h, map, s, now, rng) {
  const p = map.pallets.filter((q) => map.tiles[Math.floor(q.y)][Math.floor(q.x)] === 'P' && dist(q, s) <= CONFIG.PALLET_THREAT_RADIUS).sort((a, b) => dist(a, s) - dist(b, s))[0];
  if (!p) { h.palletRoll = null; h.respectSince = null; return null; }
  const k = isHoriz(map, Math.floor(p.x), Math.floor(p.y)) ? 'x' : 'y', side = Math.sign(s[k] - p[k]), r0 = h.palletRoll;
  if (r0?.key === p.key && r0.side && side && side !== r0.side) { // impatience: each side switch re-rolls, pressure likelier
    r0.sw = (r0.sw ?? 0) + 1; h.readUntil = now + CONFIG.HUNTER_READ_DELAY + CONFIG.HUNTER_READ_SPREAD * rng() + (h.readBonus ?? 0); if (rng() < CONFIG.PALLET_PRESSURE_CHANCE + (h.pressureBonus ?? 0) + CONFIG.PALLET_IMPATIENCE * r0.sw) r0.kind = 'pressure';
  }
  if (r0?.key === p.key && side) r0.side = side;
  if (h.palletRoll?.key !== p.key) { // pressure | respect (wait for the drop) | bait (feint at the edge to waste the drop)
    const r = rng();
    h.palletRoll = { key: p.key, p, side, kind: r < CONFIG.PALLET_PRESSURE_CHANCE + (h.pressureBonus ?? 0) ? 'pressure' : r < 1 - (h.baitChance ?? CONFIG.PALLET_BAIT_CHANCE) ? 'respect' : 'bait' }; h.respectSince = null; h.baitBack = null;
    if (h.palletRoll.kind !== 'pressure' && side && Math.sign(h[k] - p[k]) === side && catches(h, s, p, map, CONFIG.PALLET_DROP_TIME / 2, CONFIG.ATTACK_HIT_RANGE, rng)) h.palletRoll.kind = 'pressure'; // he still on this side and won't make the drop in time: no respect, run him down
  }
  if (h.palletRoll.kind === 'pressure' || (h.respectSince !== null && now - h.respectSince >= CONFIG.PALLET_RESPECT_TIME)) return null;
  return p;
}
const crosses = (a, b, p) => { // segment a -> b passes the pallet tile
  const n = Math.ceil(dist(a, b) / 0.1);
  for (let i = 0; i <= n; i++) if (Math.floor(a.x + (b.x - a.x) * i / n) === Math.floor(p.x) && Math.floor(a.y + (b.y - a.y) * i / n) === Math.floor(p.y)) return true;
  return false;
};
const cheb = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

// the body stops at a window, the blow reaches over its sill
const over = (map, a, b, ch) => { // the centre of a ch tile between a and b, or null
  for (const t of [0.25, 0.5, 0.75]) { const x = Math.floor(a.x + (b.x - a.x) * t), y = Math.floor(a.y + (b.y - a.y) * t); if (map.tiles[y]?.[x] === ch) return { x: x + 0.5, y: y + 0.5 }; }
  return null;
};

// on foot (no accel given) he moves like the survivor, only quicker to speed up (author: he was on ice; at least as nimble as the survivor):
// the heading follows the goal at once, a sharp turn cuts the speed by (1 + cos) / 2, then back up in HUNTER_ACCEL_TIME.
// A lunge (accel given) steers its velocity by that acceleration: a committed blow
function stepToward(h, map, t, speed, dt, accel) {
  const d = dist(h, t), from = { x: h.x, y: h.y };
  let vx, vy;
  if (accel === undefined) {
    const ux = d ? (t.x - h.x) / d : 0, uy = d ? (t.y - h.y) / d : 0, pv = Math.hypot(h.pvx, h.pvy);
    const ps = pv < 1e-6 ? 0 : h.spd ?? pv, pd = h.mdir ?? (pv > 1e-6 ? { x: h.pvx / pv, y: h.pvy / pv } : { x: ux, y: uy }); // the speed he means, as the survivor's: a wall he slides along does not cut it
    const base = ps * (1 + pd.x * ux + pd.y * uy) / 2;
    const v = base < speed ? Math.min(speed, base + CONFIG.HUNTER_SPEED / CONFIG.HUNTER_ACCEL_TIME * dt) : Math.max(speed, base - CONFIG.HUNTER_SPEED / CONFIG.SURVIVOR_STOP_TIME * dt);
    vx = ux * v; vy = uy * v; h.spd = v; if (d) h.mdir = { x: ux, y: uy };
  } else {
    const ex = (d ? ((t.x - h.x) / d) * speed : 0) - h.pvx, ey = (d ? ((t.y - h.y) / d) * speed : 0) - h.pvy, el = Math.hypot(ex, ey);
    const k = el ? Math.min(1, accel * dt / el) : 0;
    vx = h.pvx + ex * k; vy = h.pvy + ey * k; h.spd = Math.hypot(vx, vy); h.mdir = h.spd > 1e-9 ? { x: vx / h.spd, y: vy / h.spd } : h.mdir;
  }
  const snap = d <= Math.hypot(vx, vy) * dt;
  if (snap) { h.x = t.x; h.y = t.y; }
  else Object.assign(h, moveWithCollision(map, h, vx * dt, vy * dt, CONFIG.ENTITY_RADIUS));
  const m = dist(from, h); h.stride += m;
  h.vx = (h.x - from.x) / dt; h.vy = (h.y - from.y) / dt;
  if (m > 1e-9) h.dir = { x: (h.x - from.x) / m, y: (h.y - from.y) / m };
  const want = Math.hypot(vx, vy) * dt; // returns: ran into something (less than half the step got through along its line)
  return !snap && want > 1e-6 && ((h.x - from.x) * vx + (h.y - from.y) * vy) * dt / want < want / 2;
}

// on entering a loop: one roll of CONFIG.TRICKS; fake = the path to goal with the short side's first half closed
// the survivor sees some of his body (the centre or a shoulder), not only centre to centre: a trick is no trick then (author)
function seenBody(map, s, h) {
  const m = dist(h, s); if (m < 1e-9) return true;
  const px = -(h.y - s.y) / m * 0.35, py = (h.x - s.x) / m * 0.35;
  return [[0, 0], [px, py], [-px, -py]].some(([a, b]) => hasLineOfSight(map, s, { x: h.x + a, y: h.y + b }));
}

function trick(h, map, goal, now, rng, s) {
  const short = findPath(map, h, goal, undefined, hunterCost(map));
  if (!short || short.length > CONFIG.LOOP_RADIUS) return;
  let r = rng(), kind;
  for (const [k, w] of Object.entries(h.tricks ?? CONFIG.TRICKS)) { kind = k; if ((r -= w) < 0) break; }
  h.trick = { kind, since: now, follow: rng() < CONFIG.GUESS_FOLLOW_CHANCE }; // the side he bets on: where the run goes, or a double-think
  if (now < (h.doubleBackUntil ?? -Infinity) || (s && seenBody(map, s, h))) { if (kind === 'fake') h.trick.kind = 'plain'; h.trick.follow = true; return; } // a double-back just now, or he sees me: he commits to the run
  if (!h.trick.follow && kind === 'plain') h.doubleBackUntil = now + CONFIG.DOUBLE_BACK_COOLDOWN;
  if (kind !== 'fake') return;
  const cut = new Set(short.slice(0, Math.ceil(short.length / 2)).map((q) => `${Math.floor(q.x)},${Math.floor(q.y)}`));
  const alt = findPath(map, h, goal, (x, y) => cut.has(`${x},${y}`), hunterCost(map));
  if (alt && alt.length <= CONFIG.FAKE_MAX_RATIO * short.length) h.trick.cut = cut;
  else h.trick.kind = 'plain';
}

const reachable = (map, h, p) => findPath(map, h, p, undefined, hunterCost(map)) !== null;

function guard(h, map, g) { // target a reachable floor tile beside gen g
  const gx = Math.floor(g.x), gy = Math.floor(g.y);
  for (const [dx, dy] of DIRS) {
    if (!isFloor(map, gx + dx, gy + dy)) continue;
    const p = centre(gx + dx, gy + dy);
    if (reachable(map, h, p)) { h.target = { ...p, genId: g.id }; return true; }
  }
  return false;
}

// a chase too long without a hit: off to the most advanced gen (none started: the one farthest from the survivor)
function giveUp(h, world, now, rng) {
  toPatrol(h, world, rng); h.ignoreUntil = now + CONFIG.CHASE_GIVE_UP_IGNORE;
  const s = world.survivor, open = world.gens.filter((g) => !g.fixed);
  (open.length ? open : world.gens).sort((a, b) => b.stage - a.stage || dist(b, s) - dist(a, s)).some((g) => guard(h, world.map, g));
}

function pickPatrol(h, world, rng) {
  const { map } = world;
  h.target = null; h.breakUntil = null;
  const gs = world.powered ? (world.gates ?? []).filter((g) => g.slideStart == null && g.lever) : [];
  if (gs.length) { // the gates are powered: he walks from one lever to the other
    const q = gs.find((g) => g.id !== h.lastGen) ?? gs[0];
    h.target = { x: q.lever.x, y: q.lever.y, gateId: q.id }; return;
  }
  const pool = world.gens.filter((g) => g.id !== h.lastGen);
  if (!pool.length) pool.push(...world.gens);
  while (pool.length) if (guard(h, map, pool.splice(Math.floor(rng() * pool.length), 1)[0])) return;
  for (let i = 0; i < 30; i++) { // nothing to guard: wander to a random reachable tile
    const x = Math.floor(rng() * map.w), y = Math.floor(rng() * map.h);
    if (isFloor(map, x, y) && reachable(map, h, centre(x, y))) { h.target = centre(x, y); return; }
  }
}

function toPatrol(h, world, rng) {
  h.state = 'patrol'; h.stateUntil = null; h.vault = null; h.search = null; h.hops = {};
  pickPatrol(h, world, rng);
}

function startSearch(h, map, now, fromHere = false) { // fromHere: he already ran on past the last seen point, don't walk back to it
  const L = h.lastSeen, D = h.lastSeenDir, R = CONFIG.ENTITY_RADIUS;
  const back = fromHere && dist(h, L) > 1, points = back ? [] : [{ ...L }];
  let ahead = null;
  if (D) {
    let p = L;
    for (let t = 0.5; t <= CONFIG.SEARCH_AHEAD; t += 0.5) {
      const q = { x: L.x + D.x * t, y: L.y + D.y * t };
      if (!canWalk(map, L, q, R)) break;
      p = q;
    }
    if (p !== L) { ahead = p; if (!back || dist(h, p) > 1) points.push(p); }
  }
  const from = ahead || L, cand = [];
  for (let y = Math.floor(L.y - CONFIG.SEARCH_COVER_RADIUS); y <= L.y + CONFIG.SEARCH_COVER_RADIUS; y++)
    for (let x = Math.floor(L.x - CONFIG.SEARCH_COVER_RADIUS); x <= L.x + CONFIG.SEARCH_COVER_RADIUS; x++) {
      const c = centre(x, y);
      if (isFloor(map, x, y) && dist(L, c) <= CONFIG.SEARCH_COVER_RADIUS && !hasLineOfSight(map, L, c)) cand.push(c);
    }
  cand.sort((a, b) => dist(a, from) - dist(b, from));
  points.push(...cand.filter((c) => reachable(map, h, c)).slice(0, CONFIG.SEARCH_COVERS));
  h.state = 'search'; h.stateUntil = null; h.hops = {};
  h.search = { points, until: now + CONFIG.SEARCH_TIME, lookUntil: null, opened: new Set() };
}

const canBreak = (h, g, world) => g && g.stage >= 1 && g.stage < CONFIG.GEN_STAGES && !g.regressing && g.breaks < CONFIG.MAX_BREAKS && !world.powered && h.knownGens.has(g.id);

// Flashlight hit: until `until` he gropes blind (DBD), toward where the survivor runs or a random way, then searches where they were.
export function blindHunter(h, map, from, now, until, rng = Math.random) {
  h.blindUntil = until; h.trick = null; h.blindSwung = false; h.blindRisked = false; h.blindCue = null; h.blindEarAt = -Infinity; h.blindFrom = now; // only blinds: a break or a lunge under way goes on
  const c = CONFIG.BLIND_TOWARD_CHANCE[h.blindSkill ?? 2], r = rng(), a = (r - c) / (1 - c) * 2 * Math.PI; // one roll: the rest of it is the random heading
  h.blindGoal = r < c ? aimPoint(h, from, map) : { x: h.x + 3 * Math.cos(a), y: h.y + 3 * Math.sin(a) };
  if (h.state === 'chase') { h.lastSeen = { x: from.x, y: from.y }; h.lastSeenDir = null; } // the chase goes on: it ends only the usual way (CHASE_LOSE_TIME unseen)
}

// the light points where he walks, except while he hides it from a survivor who cannot see him; a vault locks it over the sill (DBD)
function look(h, s, map, now = 0, dt = 0) {
  if (h.state !== 'chase') h.trick = null;
  const v = h.vault, vm = v && dist(v.from, v.to);
  if (vm > 1e-9) { h.face = { x: (v.to.x - v.from.x) / vm, y: (v.to.y - v.from.y) / vm }; h.flick = null; return; }
  const b = h.breaking, bm = b && dist(h, b);
  if (bm > 1e-9) { h.face = h.dir = { x: (b.x - h.x) / bm, y: (b.y - h.y) / bm }; h.flick = null; return; } // chops facing the pallet
  const m = dist(h, s), away = now < (h.lookAwayUntil ?? -1) && m > 1e-9; // turned from the flashlight
  const eyes = h.state === 'chase' && (h.trick?.kind !== 'fake' || (h.blindSkill ?? 2) >= 1) && m > 1e-9 && m <= CONFIG.VIEW_RANGE && hasLineOfSight(map, h, s); // in a chase his camera stays on the survivor he can see (author: he looked where he walked and lost him); a fake shows the light the long way
  const L = h.lastSeen, l = L && dist(h, L); // medium/hard, out of sight by a window: the camera on the window where he was, to read the vault (author: not along the wall he walks)
  const atWin = !eyes && h.state === 'chase' && (h.blindSkill ?? 2) >= 1 && l > 1e-9 && l <= CONFIG.LOOP_RADIUS && (map.windows.some((w) => dist(w, L) <= CONFIG.WG_NEAR + 0.5) || now - (h.lastSeenAt ?? -Infinity) <= (h.reaction ?? CONFIG.HUNTER_REACTION) + 1e-9); // ... or on the survivor he hears right now, through the wall, like a human holding his aim on the corner (author: he came round it turned away)
  const fk = h.state === 'chase' && h.wg?.fake?.look, fl = fk && dist(h, fk); // a window fake: the light along the way round to him, so he sees it
  const want = away || (h.trick?.kind === 'hide' && m > 1e-9 && !seenBody(map, s, h)) ? { x: (h.x - s.x) / m, y: (h.y - s.y) / m } : fl > 1e-9 ? { x: (fk.x - h.x) / fl, y: (fk.y - h.y) / fl } : eyes ? { x: (s.x - h.x) / m, y: (s.y - h.y) / m } : atWin ? { x: (L.x - h.x) / l, y: (L.y - h.y) / l } : h.dir;
  turnFace(h, want, now, dt, away);
}

const ang = (v) => Math.atan2(v.y, v.x), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// like a human with a mouse (author): a big turn is a flick after his reaction, fast and easing into the aim; a small one is a smooth follow
function turnFace(h, want, now, dt, quick) {
  const cur = ang(h.face ?? want), wa = ang(want), gap = wrap(wa - cur);
  if (h.flick) {
    const k = Math.min(1, (now - h.flick.t) / h.flick.dur), a = h.flick.a + wrap(wa - h.flick.a) * (1 - (1 - k) ** 3); // ease-out, the aim follows what he wants now
    h.face = { x: Math.cos(a), y: Math.sin(a) };
    if (k >= 1) h.flick = null;
    return;
  }
  if (Math.abs(gap) > CONFIG.FLICK_MIN_DEG * Math.PI / 180) {
    h.flickWant ??= now;
    if (quick || now - h.flickWant >= (h.reaction ?? CONFIG.HUNTER_REACTION) - 1e-9) { h.flick = { a: cur, t: now, dur: CONFIG.FLICK_TIME * (1 + Math.abs(gap) / Math.PI) }; h.flickWant = null; }
    return; // until then he still looks the old way
  }
  h.flickWant = null;
  const a = cur + gap * Math.min(1, CONFIG.FACE_FOLLOW * dt);
  h.face = { x: Math.cos(a), y: Math.sin(a) };
}


// he acts on the survivor as seen HUNTER_REACTION ago (a human's reaction); world.survivorNow is the real one, for judging hits
export function updateHunter(h, world, now, dt, rng) {
  (h.seen ??= []).push({ t: now, s: { ...world.survivor } });
  while (h.seen.length > 1 && h.seen[1].t <= now - (h.reaction ?? CONFIG.HUNTER_REACTION) + 1e-9) h.seen.shift();
  const p = h.seen[0].s, R = h.reaction ?? CONFIG.HUNTER_REACTION, q = { x: p.x + (p.vx ?? 0) * R, y: p.y + (p.vy ?? 0) * R }; // he reads the run on: right on a straight line, wrong after a juke
  const seen = !p.vault && !p.drop && canWalk(world.map, p, q, CONFIG.ENTITY_RADIUS) ? { ...p, ...q } : p;
  world = { ...world, survivor: seen, survivorNow: world.survivor };
  look(h, world.survivor, world.map, now);
  const had = h.vault, events = update(h, world, now, dt, rng);
  look(h, world.survivor, world.map, now, dt);
  if (h.vault && !had) events.push({ type: 'hunterVault' });
  return events;
}

function update(h, world, now, dt, rng) {
  const { map, survivor: s } = world;
  const events = [];
  h.pvx = h.vx; h.pvy = h.vy; h.vx = h.vy = 0; // standing ticks end at rest; stepToward sets the real velocity

  if (h.vault) {
    const v = h.vault, k = Math.min(1, (now - v.start) / (v.until - v.start)); // glide over the sill, no teleport
    h.x = v.from.x + (v.to.x - v.from.x) * k; h.y = v.from.y + (v.to.y - v.from.y) * k;
    if (now >= v.until) h.vault = null;
    return events;
  }
  if (now < h.stunUntil) { h.trick = null; return events; } // stunned by a pallet: stands still
  if (h.breaking) {
    if (now >= h.breaking.until) { events.push({ type: 'palletBreak', x: h.breaking.x, y: h.breaking.y }); h.breaking = null; }
    return events;
  }
  if (h.lunge) {
    const r = world.survivorNow ?? s; // aims where he expects the survivor, the blow lands on the real one
    let aim = h.lunge.at ?? s; // blind: at the sound, not at him
    if (!h.lunge.at && (h.blindSkill ?? 2) >= 1 && !hasLineOfSight(map, h, s)) { // medium/hard round the corner: like a hand on the mouse, he steers for the farthest point of the way he can reach straight
      const way = findPath(map, h, s, (x, y) => 'WD'.includes(map.tiles[y][x]));
      for (const q of way?.slice(0, CONFIG.PATH_LOOKAHEAD) ?? []) if (canWalk(map, h, q, CONFIG.ENTITY_RADIUS)) aim = q;
    }
    const pv = Math.hypot(h.pvx, h.pvy), da = Math.atan2(aim.y - h.y, aim.x - h.x) - Math.atan2(h.pvy, h.pvx);
    if ((h.blindSkill ?? 2) >= 1 && pv > 1e-6 && dist(h, aim) > 1e-6) { // turn the run itself, its speed kept: the ramp below only adds speed
      const w = Math.atan2(Math.sin(da), Math.cos(da)), a = Math.atan2(h.pvy, h.pvx) + Math.sign(w) * Math.min(Math.abs(w), CONFIG.LUNGE_TURN_DEG * Math.PI / 180 * dt);
      h.pvx = Math.cos(a) * pv; h.pvy = Math.sin(a) * pv;
    }
    const bump = stepToward(h, map, aim, CONFIG.LUNGE_SPEED, dt, (h.blindSkill ?? 2) >= 1 ? Math.max(h.lunge.accel ?? Infinity, CONFIG.LUNGE_SPEED / CONFIG.LUNGE_RAMP_TIME) : h.lunge.accel ?? Infinity); // medium/hard steer a lunge at full strength (author: he did not turn enough); easy keeps the weak start
    const sill = over(map, h, r, 'W'), atSill = sill && (r.vault || dist(r, sill) <= 0.55 + CONFIG.ENTITY_RADIUS); // mid-vault or pressed to the sill; the landing spot (1 tile off) is out of reach
    const reach = CONFIG.ATTACK_HIT_RANGE + (atSill || over(map, h, r, 'D') ? CONFIG.WINDOW_REACH : 0); // a dropped pallet is a 1-tile band like a sill
    const dr = dist(h, r), los = hasLineOfSight(map, h, r), close = dr <= reach && los && r.locker?.phase !== 'in';
    h.lunge.min = Math.min(h.lunge.min ?? Infinity, dr);
    if (close || bump || now >= h.lunge.until) { // a wall, window or pallet in his way ends the swing at once (DBD), with a knock
      events.push({ type: close ? 'hit' : 'miss', bump: !close && bump, viaWindow: !!over(map, h, r, 'W'), swing: { d: +dr.toFixed(2), closest: +h.lunge.min.toFixed(2), reach: +reach.toFixed(2), los, h: [+h.x.toFixed(2), +h.y.toFixed(2)], s: [+r.x.toFixed(2), +r.y.toFixed(2)] } }); // swing: ?debug logs why a blow missed
      h.recoverStart = now; h.bloody = close;
      if (close) h.chaseSince = now;
      h.recoverUntil = now + (close ? CONFIG.HIT_RECOVERY : CONFIG.MISS_RECOVERY);
      h.lunge = null;
    }
    return events;
  }
  if (now < h.blindUntil) { // blind: no sight, only ears; a heard noise is where he gropes and later searches
    h.trick = null;
    const k = h.blindSkill ?? 2, real = world.survivorNow ?? s;
    const fresh = world.noises.filter((n) => n.t > h.noiseT);
    if (fresh.length) h.noiseT = Math.max(...fresh.map((n) => n.t));
    const heard = CONFIG.BLIND_USES_EARS[k] && fresh.filter((n) => dist(h, n) <= n.radius).sort((a, b) => b.t - a.t)[0];
    if (heard) { h.blindGoal = { x: heard.x, y: heard.y }; h.lastSeen = { x: heard.x, y: heard.y }; h.lastSeenDir = null; if (h.state !== 'chase') startSearch(h, map, h.blindUntil); }
    const steps = now >= (h.blindEarAt ?? -Infinity) && !real.locker && Math.hypot(real.vx ?? 0, real.vy ?? 0) > 0.1 && dist(h, real) <= CONFIG.BLIND_HEAR_STEPS[k]; // quiet steps nearby, read now and then
    let ear = null, dim = false;
    if (steps) { const e = CONFIG.BLIND_HEAR_ERROR; ear = { x: real.x + (rng() - 0.5) * 2 * e, y: real.y + (rng() - 0.5) * 2 * e }; h.blindEarAt = now + CONFIG.BLIND_HEAR_EVERY; } // only roughly where
    const fade = Math.min(1, (now - (h.blindFrom ?? now)) / Math.max(1e-9, h.blindUntil - (h.blindFrom ?? now))); // the white screen clears toward the end
    if (CONFIG.BLIND_USES_EARS[k] && canSee(h, real, map) && dist(h, real) <= CONFIG.VIEW_RANGE * Math.max(0, (fade - CONFIG.BLIND_CLEAR_FROM) / (1 - CONFIG.BLIND_CLEAR_FROM)) ** 2) { ear = { x: real.x, y: real.y }; dim = true; } // a dim picture already: medium/hard make use of it
    if (ear) {
      h.blindGoal = ear;
      if (!h.lastSeen || dist(h.lastSeen, ear) > 1) { h.lastSeen = { ...ear }; h.lastSeenDir = null; if (h.state !== 'chase') startSearch(h, map, h.blindUntil); }
    }
    const at = ear ?? heard, d = at && dist(h, at);
    const sure = at && h.blindCue && now - h.blindCue.t <= CONFIG.BLIND_SURE_GAP + 1e-9 && dist(h.blindCue, at) <= CONFIG.BLIND_SURE_DIST; // a human swings blind only once two sounds agree
    if (at) h.blindCue = { x: at.x, y: at.y, t: now };
    const risk = !dim && sure && !h.blindRisked && d <= CONFIG.LUNGE_RANGE && now >= h.recoverUntil && (h.blindRisked = true); // one decision per blindness: swing at a sound or wait for the eyes
    if (CONFIG.BLIND_SWING[k] && !h.blindSwung && (dim ? d <= CONFIG.LUNGE_RANGE : risk && rng() < CONFIG.BLIND_RISK) && now >= h.recoverUntil) { // hard: one swing per blindness; at a mere sound only sometimes (author: a risk, usually he follows by ear and hits once he sees)
      h.blindSwung = true;
      const f = d > 0.3 ? { x: (at.x - h.x) / d, y: (at.y - h.y) / d } : h.face ?? h.dir, L = CONFIG.LUNGE_SPEED * CONFIG.LUNGE_TIME; // the swing goes its full length that way (a sound right under him: where he faces)
      h.lunge = { at: { x: h.x + f.x * L, y: h.y + f.y * L }, until: now + CONFIG.LUNGE_TIME, accel: Math.hypot(CONFIG.LUNGE_SPEED * f.x - h.pvx, CONFIG.LUNGE_SPEED * f.y - h.pvy) / CONFIG.LUNGE_RAMP_TIME };
      h.vx = h.pvx; h.vy = h.pvy;
      return update(h, world, now, dt, rng);
    }
    const sp = CONFIG.HUNTER_SPEED * (h.speedMult ?? 1) * CONFIG.BLIND_SPEED_MULT[k];
    if (h.blindGoal && advance(h, map, h.blindGoal, now, dt, sp) === 'nopath') stepToward(h, map, h.blindGoal, sp, dt); // blind, he still vaults and breaks on the way; a goal in a wall: just that way
    return events;
  }
  const slow = now < h.recoverUntil, speed = CONFIG.HUNTER_SPEED * (h.speedMult ?? 1) * (slow ? CONFIG.RECOVERY_SPEED_MULT : 1);

  for (const g of world.gens) if (g.stage >= 1 && !h.knownGens.has(g.id) && seesGen(h, g, map)) h.knownGens.add(g.id);
  for (const q of world.gates ?? []) { // newly lit lever lamps he can see: someone was just there (DBD), he goes to check
    const lit = q.slideStart == null ? Math.floor((3 * q.progress) / CONFIG.GATE_OPEN_TIME + 1e-6) : 0;
    if (lit > ((h.seenLamps ??= {})[q.id] ?? 0) && seesGen(h, q.lever, map)) {
      h.seenLamps[q.id] = lit;
      if (h.state !== 'chase' && !h.opening) { h.state = 'investigate'; h.target = { x: q.lever.x, y: q.lever.y }; h.stateUntil = null; h.breakUntil = null; }
    }
  }

  let sees = canSee(h, s, map);
  if (sees && h.state !== 'chase' && now < h.ignoreUntil && dist(h, s) > CONFIG.CHASE_GIVE_UP_NEAR) sees = false; // just gave up on him
  if (sees) {
    if (h.state === 'chase' && h.lastSeen && dist(h.lastSeen, s) > 0.01) {
      const m = dist(h.lastSeen, s);
      h.lastSeenDir = { x: (s.x - h.lastSeen.x) / m, y: (s.y - h.lastSeen.y) / m };
    }
    if (h.state !== 'chase') { h.state = 'chase'; if (!(now - (h.chaseLastAt ?? -Infinity) <= CONFIG.CHASE_RESUME_WINDOW)) h.chaseSince = now; // picked up again soon: the same give-up clock (author)
      h.breakUntil = null; h.stateUntil = null; h.lastSeenDir = null; }
    const land = s.vault?.to && !s.vault.pallet && s.vault.to; // seen in a window: the side he lands on, not the sill (on the sill the way snaps to the near side)
    h.lastSeen = land ? { x: land.x, y: land.y } : { x: s.x, y: s.y }; h.lastSeenAt = now;
  }

  const fresh = world.noises.filter((n) => n.t > h.noiseT);
  if (fresh.length) {
    h.noiseT = Math.max(...fresh.map((n) => n.t));
    const heard = fresh.filter((n) => dist(h, n) <= n.radius).sort((a, b) => b.t - a.t)[0];
    if (heard && h.target?.genId && now < h.ignoreUntil && dist(heard, h.target) <= CONFIG.CHASE_GIVE_UP_NEAR + 1) h.ignoreUntil = -Infinity; // noise at the gen he is checking: fair game again
    if (heard && h.state !== 'chase') {
      h.state = 'investigate'; h.target = { x: heard.x, y: heard.y }; h.stateUntil = null; h.breakUntil = null;
    }
    else if (heard && !sees) { h.lastSeen = { x: heard.x, y: heard.y }; h.lastSeenAt = now; h.lastSeenDir = null; h.goal = null; } // in chase a noise is where he is now
    if (heard?.lockerId && !sees) h.opening = { lockerId: heard.lockerId, until: null }; // heard a locker slam: he goes and opens it
  }

  if (sees && s.locker?.phase === 'enter') h.opening = { lockerId: s.locker.id, until: h.opening?.lockerId === s.locker.id ? h.opening.until : null }; // saw him climb in, even slowly
  if (sees && h.opening?.until === null && s.locker?.id !== h.opening.lockerId) h.opening = null; // on the way he drops it for the chase; once opening, he finishes (DBD); seeing him climb into that very locker, he keeps going for it
  if (h.opening) { // walk to the door, then LOCKER_SEARCH_TIME to open it; the game decides if someone is inside
    const o = h.opening, l = map.lockers.find((q) => q.id === o.lockerId), f = { x: l.x + l.face.x, y: l.y + l.face.y };
    if (o.until === null) {
      const r = dist(h, f) <= 0.5 ? 'arrived' : advance(h, map, f, now, dt, speed);
      if (r === 'nopath') h.opening = null;
      else if (r === 'arrived' && now >= h.recoverUntil) { o.until = now + CONFIG.LOCKER_SEARCH_TIME; h.dir = { x: -l.face.x, y: -l.face.y }; events.push({ type: 'lockerCreak' }); }
    } else if (now >= o.until) {
      events.push({ type: 'lockerOpen', lockerId: o.lockerId }); h.opening = null;
      if (h.state !== 'search' && h.state !== 'chase') { h.lastSeen = f; h.lastSeenDir = null; startSearch(h, map, now); } // empty: he searches on from here
      if (h.search) (h.search.opened ??= new Set()).add(o.lockerId);
    }
    return events;
  }

  const hz = world.hatch; // an open hatch he sees (not in a chase): he goes and shuts it, the game powers the gates
  if (h.state === 'chase' || !hz?.open) h.closing = null;
  else if (!h.closing && canSee(h, hz, map)) h.closing = { until: null };
  if (h.closing) {
    if (h.closing.until === null) {
      const r = dist(h, hz) <= 0.5 ? 'arrived' : advance(h, map, hz, now, dt, speed);
      if (r === 'nopath') h.closing = null;
      else if (r === 'arrived' && now >= h.recoverUntil) h.closing.until = now + CONFIG.HATCH_CLOSE_TIME;
    } else if (now >= h.closing.until) { events.push({ type: 'hatchClose' }); h.closing = null; }
    return events;
  }

  if (h.state === 'chase' && now - h.chaseSince >= (h.giveUpTime ?? CONFIG.CHASE_GIVE_UP)) { giveUp(h, world, now, rng); h.chaseLastAt = -Infinity; return events; } // a chase after giving up starts afresh
  if (h.state === 'chase') h.chaseLastAt = now;
  if (h.state === 'chase') {
    const d = dist(h, s), v = s.vault, walk = canWalk(map, h, s, CONFIG.ENTITY_RADIUS);
    const sp = h.sPrev ? dist(h.sPrev, s) / dt : 0; h.sPrev = { x: s.x, y: s.y }; // how fast he really moves: running, walking or still
    const heard = !sees && d <= (s.running ? CONFIG.CHASE_HEAR_RADIUS : sp > 0.1 ? CONFIG.CHASE_HEAR_WALK : -1) && s.locker?.phase !== 'in'; // hears him behind his back: a turned-away light can still work a loop
    if (heard) {
      const m = h.lastSeen ? dist(h.lastSeen, s) : 0;
      if (m > 0.01) h.lastSeenDir = { x: (s.x - h.lastSeen.x) / m, y: (s.y - h.lastSeen.y) / m }; // heard moving: the prediction follows the sound, not a stale sighting
      h.lastSeen = { x: s.x, y: s.y }; h.lastSeenAt = now;
    }
    if (h.trick && (walk || d > CONFIG.LOOP_RADIUS || now - h.lastSeenAt > 1)) { // the loop is over
      if (h.trick.kind === 'hide' && walk && d <= CONFIG.LUNGE_RANGE) h.flick = { a: ang(h.face ?? h.dir), t: now, dur: CONFIG.FLICK_TIME * 1.5 }; // ambush: a planned flick onto him, no reaction to wait
      h.trick = null;
    }
    const known = sees || heard;
    let a = known ? aimPoint(h, s, map) : s;
    if (sees && walk && !h.trick && !s.vault && d > CONFIG.LUNGE_RANGE) a = cutOff(h, s, a, map, d); // the shift shrinks as he closes in, or he would park out of lunge range
    const gv = sees && !s.vault && d > CONFIG.LUNGE_RANGE ? guessVault(h, s, map, now, rng) : (h.guess = null);
    if (gv) a = gv;
    let swing = false; // one roll per window vault, just beyond lunge range
    const winV = v && !v.pallet && v.to && (h.blindSkill ?? 2) >= 1; // medium/hard time a swing into a window, no roll and no blind swing at it
    if (winV) swing = !slow && sees && windowLunge(h, v, map, now);
    else if (!slow && sees && v && !v.pallet && h.swingVault !== v && d > CONFIG.LUNGE_RANGE && d <= CONFIG.LUNGE_RANGE + CONFIG.WINDOW_SWING_EXTRA) { h.swingVault = v; swing = rng() < CONFIG.WINDOW_SWING_CHANCE; }
    const p = livePallet(h, map, s, now, rng);
    let goal = known ? a : h.lastSeen;
    if (!known && h.lastSeenDir) { // lost him: run on to where he should be by now, not to where he was
      const L = h.lastSeen, D = h.lastSeenDir, far = Math.min(CONFIG.SURVIVOR_SPEED * (now - h.lastSeenAt), CONFIG.SEARCH_AHEAD);
      for (let t = 0.25; t <= far; t += 0.25) { const q = { x: L.x + D.x * t, y: L.y + D.y * t }; if (!canWalk(map, L, q, CONFIG.ENTITY_RADIUS)) break; goal = q; }
    }
    if (known) h.goal = goal;
    else if (h.goal && now - h.lastSeenAt < (h.reaction ?? CONFIG.HUNTER_REACTION)) goal = h.goal; // flickering at the edge of hearing/sight: keep heading, don't dither
    const winVault = s.vault?.to && !s.vault.pallet && (h.blindSkill ?? 2) >= 1; // medium/hard: a window vault shows his side, no more betting: round to it (author)
    if (winVault) h.trick = null;
    if (s.vault?.to && !s.vault.pallet) h.via = null; // he crossed to the other side: the side the hunter went round by is void (it kept him on a 19-tile way, flickering, 5 tiles from him)
    if (!h.trick && !gv && known && !walk && !winVault && d <= CONFIG.CHASE_HEAR_RADIUS) trick(h, map, goal, now, rng, s); // a loop is close work, not a run between structures
    if (h.trick?.kind === 'plain' && known && !walk && !gv) { // round a loop he meets the survivor from the side he bets on
      const m = Math.hypot(s.vx ?? 0, s.vy ?? 0), f = h.trick.follow ? 1 : -1;
      if (!h.trick.side && m > 0.1) h.trick.side = { x: f * s.vx / m, y: f * s.vy / m }; // fixed once: a reversal can beat his bet
      const D = h.trick.side, far = CONFIG.SURVIVOR_SPEED * CONFIG.GUESS_LEAD;
      for (let t = 0.25; D && t <= far; t += 0.25) { const q = { x: s.x + D.x * t, y: s.y + D.y * t }; if (!canWalk(map, s, q, CONFIG.ENTITY_RADIUS)) break; goal = q; }
    }
    if (h.trick?.kind === 'fake' && (s.vault || now - h.trick.since >= CONFIG.FAKE_TIME)) { h.trick.kind = 'plain'; h.doubleBackUntil = now + CONFIG.DOUBLE_BACK_COOLDOWN; } // vault: cut to the landing spot; the turn is a double-back
    const wg = (h.blindSkill ?? 2) >= 1 && !gv && known && !walk && d > CONFIG.LUNGE_RANGE ? windowGame(h, s, map, now, rng, world.windowLocked, world.survivorNow ?? s) : (h.wg = null);
    if (wg) { goal = wg; h.trick = null; }
    const ps = sees ? s : h.lastSeen; // out of sight he goes by where he saw him last; only a survivor holding at a window (a runner is the loop tricks' work)
    const pr = (h.blindSkill ?? 2) >= 1 && !h.wg && !walk && !gv && ps && !s.vault && Math.hypot(s.vx ?? 0, s.vy ?? 0) <= 0.5 && dist(h, ps) > CONFIG.LUNGE_RANGE ? press(h, ps, map, world.windowLocked) : (h.press = null);
    if (pr) { goal = pr; h.trick = null; }
    const cut = h.trick?.kind === 'fake' && h.trick.cut;
    const blocked = p && ((x, y) => p.key === `${x},${y}`), from = { x: h.x, y: h.y, stride: h.stride, spd: h.spd, mdir: h.mdir }; // stride too: no footsteps while he holds; spd, mdir: a step undone leaves no momentum
    const way = p && findPath(map, h, goal, blocked, hunterCost(map)), detour = !!way && way.length <= CONFIG.PALLET_DETOUR_MAX; // a long way round: he waits at the edge instead, no back-and-forth as the survivor switches sides
    const zone = pr && h.press?.zone, avoid = (x, y) => (detour && blocked(x, y)) || (cut && cut.has(`${x},${y}`)) || (zone && zone.has(`${x},${y}`)); // a live pallet, the faked short side, the survivor's closed side
    const k = p && (isHoriz(map, Math.floor(p.x), Math.floor(p.y)) ? 'x' : 'y');
    const hold = p && !detour && Math.sign(h[k] - p[k]) * Math.sign(s[k] - p[k]) <= 0; // on his own side the stun can't hit him
    const overD = over(map, h, s, 'D'); // his body stops at its near edge
    if (v?.pallet && sees && h.lastHop !== v) { h.lastHop = v; h.hops[v.key] = (h.hops[v.key] ?? 0) + 1; }
    // the dropped pallet to break (DBD): one he stands beside, or one hopped PALLET_HOPS_TO_BREAK times this chase; only while
    // the loop is live: he knows where the survivor is, can't walk straight to him, and the survivor is near it on the far side
    const pal = (x, y) => map.tiles[y]?.[x] === 'D' && { x: x + 0.5, y: y + 0.5, key: `${x},${y}`, ax: isHoriz(map, x, y) ? 'x' : 'y' };
    const near = [];
    for (let y = Math.floor(h.y) - 1; y <= Math.floor(h.y) + 1; y++) for (let x = Math.floor(h.x) - 1; x <= Math.floor(h.x) + 1; x++) { const q = pal(x, y); if (q && dist(h, q) <= 1.05) near.push(q); }
    const hopped = Object.keys(h.hops).filter((key) => h.hops[key] >= CONFIG.PALLET_HOPS_TO_BREAK).map((key) => pal(...key.split(',').map(Number)));
    const kill = known && !walk && [...near, ...hopped].find((q) => q && dist(s, q) <= CONFIG.PALLET_LOOP_REACH &&
      (v?.key === q.key || Math.sign(h[q.ax] - q[q.ax]) * Math.sign(s[q.ax] - q[q.ax]) < 0));
    const walkIn = h.palletRoll?.kind === 'pressure' && map.tiles[Math.floor(h.palletRoll.p.y)][Math.floor(h.palletRoll.p.x)] === 'P' && crosses(h, s, h.palletRoll.p); // pressing a standing pallet he walks into its zone, no lunge past the drop (DBD: he can be stunned)
    if (!sees && now - h.lastSeenAt >= CONFIG.CHASE_LOSE_TIME) startSearch(h, map, now);
    else if (!slow && (sees || (heard && (h.blindSkill ?? 2) >= 1)) && ((sees && !winV && d <= CONFIG.LUNGE_RANGE + (world.lit && (h.blindSkill ?? 2) >= 1 ? CONFIG.FLASH_LUNGE_EXTRA : 0)) || swing || ((h.blindSkill ?? 2) >= 1 && !p && s.vault?.to && d <= CONFIG.LUNGE_SPEED * CONFIG.LUNGE_TIME + CONFIG.ATTACK_HIT_RANGE && lungeReaches(h, s, map, now))) && !walkIn && !(overD && dist(overD, s) > CONFIG.ATTACK_HIT_RANGE + CONFIG.WINDOW_REACH - 0.5 - CONFIG.ENTITY_RADIUS)) { // in range he swings, over a pallet too (DBD), if the blow can reach past it; respect only governs the approach
      h.trick = null; h.guess = null; // a swing ends any vault guess
      h.lunge = { until: now + CONFIG.LUNGE_TIME, accel: Math.hypot(CONFIG.LUNGE_SPEED * (s.x - h.x) / (d || 1) - h.pvx, CONFIG.LUNGE_SPEED * (s.y - h.y) / (d || 1) - h.pvy) / CONFIG.LUNGE_RAMP_TIME }; // full speed toward him in LUNGE_RAMP_TIME from any start or heading
      h.vx = h.pvx; h.vy = h.pvy; // the re-entry below must start the ramp from the speed he had
      return update(h, world, now, dt, rng);
    } else if (kill) { // go to the pallet on his side and break it, even when a way round is shorter
      if (dist(h, kill) <= 1.05 && !slow) h.breaking = { x: kill.x, y: kill.y, until: now + CONFIG.PALLET_BREAK_TIME };
      else advance(h, map, { x: kill.x, y: kill.y, [kill.ax]: kill[kill.ax] + Math.sign(h[kill.ax] - kill[kill.ax] || 1) }, now, dt, speed);
    } else if (!cut && !pr && sees && canWalk(map, h, a, CONFIG.ENTITY_RADIUS) && !(p && crosses(h, a, p))) stepToward(h, map, a, speed, dt);
    else {
      const r = advance(h, map, goal, now, dt, speed, detour || cut || zone ? avoid : undefined);
      if (r === 'nopath' && cut) h.trick.kind = 'plain'; // the long side closed: take the short one next tick
      else if (r === 'nopath') toPatrol(h, world, rng);
      else if (r === 'arrived' && !known) startSearch(h, map, now, true); // nothing to see here: read the scratches at once, don't idle out CHASE_LOSE_TIME
    }
    const R = CONFIG.PALLET_STUN_RADIUS + CONFIG.ENTITY_RADIUS;
    if (p && now < h.readUntil && !h.lunge) { Object.assign(h, from); h.vx = h.vy = h.pvx = h.pvy = 0; } // reading a side switch: he stands a moment
    if (hold && !h.lunge && cheb(h, p) < R && cheb(h, p) < cheb(from, p)) { // wait outside the stun zone, facing the survivor
      Object.assign(h, from); h.vx = h.vy = 0; h.vault = null; h.breaking = null;
      const m = dist(h, s); if (m > 1e-9) h.dir = { x: (s.x - h.x) / m, y: (s.y - h.y) / m };
      h.respectSince ??= now;
    }
    if (hold && !h.lunge && h.palletRoll?.kind === 'bait') { // at the edge he steps back, then comes again, hoping for a wasted drop
      if (h.respectSince !== null && !(now < h.baitBack) && cheb(h, p) < R + 0.2) { h.baitBack = now + CONFIG.BAIT_BACK_TIME; h.pvx = h.pvy = 0; } // turns from a standstill, no drift into the zone
      if (now < h.baitBack) { Object.assign(h, from); stepToward(h, map, { x: h.x, y: h.y, [k]: p[k] + Math.sign(h[k] - p[k]) * (R + 1.5) }, speed, dt); }
    }
    return events;
  }

  if (h.state === 'search') {
    const q = h.search;
    const t0 = Math.max(h.lastSeenAt, h.bloodT); // smell fresh blood in 360 degrees, no cone
    const drop = [...(world.blood ?? []), ...(world.scratches ?? [])].filter((b) => b.t > t0 && dist(h, b) <= CONFIG.VIEW_RANGE && hasLineOfSight(map, h, b)).sort((a, b) => b.t - a.t)[0];
    if (drop) { q.points = [{ x: drop.x, y: drop.y }]; q.lookUntil = null; q.until = now + CONFIG.SEARCH_TIME; h.bloodT = drop.t; }
    // a sign he is near (fresh scratches that end, a seen half-fixed generator): the lockers round it go on the list, nearest first
    const clue = drop && world.scratches?.includes(drop) ? drop : world.gens.find((g) => g.stage > 0 && !g.fixed && seesGen(h, g, map));
    q.opened ??= new Set();
    if (clue) q.points.push(...map.lockers.filter((l) => dist(l, clue) <= CONFIG.LOCKER_SEARCH_RADIUS && !q.opened.has(l.id) && !q.points.some((p) => p.lockerId === l.id))
      .sort((a, b) => dist(a, clue) - dist(b, clue)).map((l) => ({ x: l.x + l.face.x, y: l.y + l.face.y, lockerId: l.id })));
    if (q.points[0]?.lockerId && q.lookUntil === null) { h.opening = { lockerId: q.points.shift().lockerId, until: null }; return events; }
    if (now >= q.until || !q.points.length) { toPatrol(h, world, rng); return events; }
    if (q.lookUntil !== null) {
      if (now >= q.lookUntil) { q.points.shift(); q.lookUntil = null; }
      return events;
    }
    const r = advance(h, map, q.points[0], now, dt, speed);
    if (r === 'nopath') q.points.shift();
    else if (r === 'arrived') q.lookUntil = now + CONFIG.SEARCH_LOOK;
    return events;
  }

  if (h.state === 'investigate') {
    if (h.stateUntil === null) {
      const r = advance(h, map, h.target, now, dt, speed);
      if (r === 'nopath') toPatrol(h, world, rng);
      else if (r === 'arrived') h.stateUntil = now + LOOK_INVESTIGATE;
      return events;
    }
    if (now >= h.stateUntil) toPatrol(h, world, rng);
    return events;
  }

  // patrol
  if (!h.target) pickPatrol(h, world, rng);
  if (!h.target) return events;
  const g = h.target.genId && world.gens.find((q) => q.id === h.target.genId);
  if (h.breakUntil !== null) {
    if (!canBreak(h, g, world)) { h.lastGen = g?.id ?? null; pickPatrol(h, world, rng); }
    else if (now >= h.breakUntil) {
      events.push({ type: 'break', genId: g.id });
      h.lastGen = g.id; pickPatrol(h, world, rng);
    }
    return events;
  }
  const r = advance(h, map, h.target, now, dt, speed);
  if (r === 'nopath') pickPatrol(h, world, rng);
  else if (r === 'arrived' && now >= h.recoverUntil) {
    if (canBreak(h, g, world)) h.breakUntil = now + BREAK_TIME;
    else { h.lastGen = g?.id ?? h.target.gateId ?? null; pickPatrol(h, world, rng); }
  }
  return events;
}
