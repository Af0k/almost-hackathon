import { CONFIG } from './config.js';
import { findPath, hasLineOfSight, isSolid, moveWithCollision } from './map.js';

const BREAK_TIME = 1.8, LOOK_INVESTIGATE = 4, LOOK_SEARCH = 6, SEARCH_RADIUS = 3;
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const isFloor = (map, x, y) => !isSolid(map, x, y) && map.tiles[y][x] !== 'W';
const centre = (x, y) => ({ x: Math.floor(x) + 0.5, y: Math.floor(y) + 0.5 });

export const createHunter = (spawn) => ({
  x: spawn.x, y: spawn.y, state: 'patrol', target: null, path: null, lastSeen: null, lastSeenAt: -Infinity,
  stateUntil: null, recoverUntil: 0, windup: null, vault: null, knownFixed: new Set(),
  dir: { x: 1, y: 0 }, noiseT: -Infinity, lastGen: null, breakUntil: null,
});

export function canSee(h, s, map) {
  const d = dist(h, s);
  if (d > CONFIG.VIEW_RANGE) return false;
  if (d > 1e-9 && ((s.x - h.x) * h.dir.x + (s.y - h.y) * h.dir.y) / d < Math.cos((CONFIG.VIEW_CONE_DEG / 2) * Math.PI / 180)) return false;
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

// Walks toward goal along a fresh BFS path each tick. Returns 'arrived' | 'moving' | 'nopath'.
function advance(h, map, goal, now, dt) {
  const path = findPath(map, h, goal);
  if (!path) return 'nopath';
  h.path = path;
  if (path.length && map.tiles[Math.floor(path[0].y)][Math.floor(path[0].x)] === 'W') {
    // land on the far side of the window, mirrored from our tile: path[1] may be missing or be the window itself
    const c = centre(h.x, h.y), w = path[0];
    h.vault = { to: { x: 2 * w.x - c.x, y: 2 * w.y - c.y }, until: now + CONFIG.VAULT_TIME_HUNTER };
    return 'moving';
  }
  let t = path.length ? path[0] : goal;
  if (path.length) { // line up with the lane first so corners are not clipped
    const c = centre(h.x, h.y);
    if (path[0].y === c.y && Math.abs(h.y - c.y) > 0.05) t = { x: h.x, y: c.y };
    else if (path[0].x === c.x && Math.abs(h.x - c.x) > 0.05) t = { x: c.x, y: h.y };
  }
  const d = dist(h, t);
  if (!path.length && d < 0.1) return 'arrived';
  const step = CONFIG.HUNTER_SPEED * dt;
  const from = { x: h.x, y: h.y };
  if (d <= step) { h.x = t.x; h.y = t.y; }
  else Object.assign(h, moveWithCollision(map, h, ((t.x - h.x) / d) * step, ((t.y - h.y) / d) * step, CONFIG.ENTITY_RADIUS));
  const m = dist(from, h);
  if (m > 1e-9) h.dir = { x: (h.x - from.x) / m, y: (h.y - from.y) / m };
  return 'moving';
}

const reachable = (map, h, p) => findPath(map, h, p) !== null;

function pickPatrol(h, world, rng) {
  const { map } = world;
  h.target = null; h.breakUntil = null;
  const pool = world.gens.filter((g) => g.id !== h.lastGen);
  if (!pool.length) pool.push(...world.gens);
  while (pool.length) {
    const g = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    const gx = Math.floor(g.x), gy = Math.floor(g.y);
    for (const [dx, dy] of DIRS) {
      if (!isFloor(map, gx + dx, gy + dy)) continue;
      const p = centre(gx + dx, gy + dy);
      if (reachable(map, h, p)) { h.target = { ...p, genId: g.id }; return; }
    }
  }
  for (let i = 0; i < 30; i++) { // nothing to guard: wander to a random reachable tile
    const x = Math.floor(rng() * map.w), y = Math.floor(rng() * map.h);
    if (isFloor(map, x, y) && reachable(map, h, centre(x, y))) { h.target = centre(x, y); return; }
  }
}

function toPatrol(h, world, rng) {
  h.state = 'patrol'; h.stateUntil = null; h.vault = null;
  pickPatrol(h, world, rng);
}

const canBreak = (h, g, world) => g && g.fixed && g.breaks < CONFIG.MAX_BREAKS && !world.exitOpen && h.knownFixed.has(g.id);

export function updateHunter(h, world, now, dt, rng) {
  const { map, survivor: s } = world;
  const events = [];

  if (h.vault) {
    if (now >= h.vault.until) { h.x = h.vault.to.x; h.y = h.vault.to.y; h.vault = null; }
    return events;
  }
  if (h.windup !== null) {
    h.windup -= dt;
    if (h.windup <= 1e-9) {
      const hit = dist(h, s) <= CONFIG.ATTACK_HIT_RANGE;
      events.push({ type: hit ? 'hit' : 'miss' });
      h.recoverUntil = now + (hit ? CONFIG.HIT_RECOVERY : CONFIG.MISS_RECOVERY);
      h.windup = null;
    }
    return events;
  }
  if (now < h.recoverUntil) return events;

  for (const g of world.gens) if (g.fixed && !h.knownFixed.has(g.id) && seesGen(h, g, map)) h.knownFixed.add(g.id);

  const sees = canSee(h, s, map);
  if (sees) {
    if (h.state !== 'chase') { h.state = 'chase'; h.breakUntil = null; h.stateUntil = null; }
    h.lastSeen = { x: s.x, y: s.y }; h.lastSeenAt = now;
  }

  const fresh = world.noises.filter((n) => n.t > h.noiseT);
  if (fresh.length) {
    h.noiseT = Math.max(...fresh.map((n) => n.t));
    const heard = fresh.filter((n) => dist(h, n) <= n.radius).sort((a, b) => b.t - a.t)[0];
    if (heard && h.state !== 'chase') {
      h.state = 'investigate'; h.target = { x: heard.x, y: heard.y }; h.stateUntil = null; h.breakUntil = null;
    }
  }

  if (h.state === 'chase') {
    if (!sees && now - h.lastSeenAt >= CONFIG.CHASE_LOSE_TIME) {
      h.state = 'search'; h.target = { ...h.lastSeen }; h.stateUntil = null;
    } else if (sees && dist(h, s) <= CONFIG.ATTACK_RANGE) {
      h.windup = CONFIG.ATTACK_WINDUP;
      return updateHunter(h, world, now, dt, rng);
    } else if (advance(h, map, sees ? s : h.lastSeen, now, dt) === 'nopath') toPatrol(h, world, rng);
    return events;
  }

  if (h.state === 'investigate' || h.state === 'search') {
    if (h.stateUntil === null) {
      const r = advance(h, map, h.target, now, dt);
      if (r === 'nopath') toPatrol(h, world, rng);
      else if (r === 'arrived') h.stateUntil = now + (h.state === 'search' ? LOOK_SEARCH : LOOK_INVESTIGATE);
      return events;
    }
    if (now >= h.stateUntil) { toPatrol(h, world, rng); return events; }
    if (h.state === 'search') {
      if (h.wander && advance(h, map, h.wander, now, dt) === 'moving') return events;
      h.wander = null;
      for (let i = 0; i < 5 && !h.wander; i++) {
        const x = Math.floor(h.lastSeen.x + (rng() * 2 - 1) * SEARCH_RADIUS), y = Math.floor(h.lastSeen.y + (rng() * 2 - 1) * SEARCH_RADIUS);
        if (isFloor(map, x, y) && reachable(map, h, centre(x, y))) h.wander = centre(x, y);
      }
    }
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
  const r = advance(h, map, h.target, now, dt);
  if (r === 'nopath') pickPatrol(h, world, rng);
  else if (r === 'arrived') {
    if (canBreak(h, g, world)) h.breakUntil = now + BREAK_TIME;
    else { h.lastGen = g?.id ?? null; pickPatrol(h, world, rng); }
  }
  return events;
}
