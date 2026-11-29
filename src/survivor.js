import { CONFIG } from './config.js';
import { isHoriz, moveWithCollision, tileAt } from './map.js';
import { isLockedForSurvivor, recordSurvivorVault } from './windows.js';

export const createSurvivor = (spawn) => ({ x: spawn.x, y: spawn.y, vx: 0, vy: 0, spd: 0, walkSpeed: CONFIG.SURVIVOR_WALK_SPEED, hits: 0, hasteUntil: 0, vault: null, drop: null, running: false, lastHitAt: -Infinity,
  item: null, action: null, dir: { x: 1, y: 0 }, stride: 0, eHeld: false, eLatch: false });

export function hitSurvivor(s, now) {
  s.hits++; s.lastHitAt = now; s.action = null;
  if (s.hits === 1) s.hasteUntil = now + CONFIG.HASTE_TIME;
  return s.hits >= CONFIG.MAX_HITS ? 'down' : 'injured';
}

// key of a pallet tile (the one the hunter is breaking): it cannot be vaulted then (DBD)
export const palletKey = (p) => p ? `${Math.floor(p.x)},${Math.floor(p.y)}` : null;
export function vaultPlan(s, map, ws, now, busy = null) {
  // vault zone: within VAULT_ZONE_DEPTH of the tile along the crossing axis and VAULT_ZONE_SIDE along the wall, either side
  let t = null, pal = false, best = Infinity;
  const cands = map.windows.filter((w) => !isLockedForSurvivor(ws, w.key, now)).map((w) => ({ ...w }));
  for (let ty = Math.floor(s.y) - 2; ty <= Math.floor(s.y) + 2; ty++)
    for (let tx = Math.floor(s.x) - 2; tx <= Math.floor(s.x) + 2; tx++)
      if (tileAt(map, tx, ty) === 'D' && `${tx},${ty}` !== busy) cands.push({ x: tx + 0.5, y: ty + 0.5, key: `${tx},${ty}`, pallet: true });
  for (const c of cands) {
    const h = isHoriz(map, Math.floor(c.x), Math.floor(c.y)), dn = h ? s.x - c.x : s.y - c.y, dw = h ? s.y - c.y : s.x - c.x, d = Math.hypot(dn, dw);
    if (Math.abs(dn) <= CONFIG.VAULT_ZONE_DEPTH && Math.abs(dw) <= CONFIG.VAULT_ZONE_SIDE && d < best) { best = d; t = c; pal = !!c.pallet; }
  }
  if (!t) return null;
  const tx = Math.floor(t.x), ty = Math.floor(t.y);
  const horiz = isHoriz(map, tx, ty);
  const sign = (horiz ? s.x < t.x : s.y < t.y) ? 1 : -1;
  const to = horiz ? { x: t.x + sign, y: t.y } : { x: t.x, y: t.y + sign };
  const sill = horiz ? { x: t.x - sign * 0.55, y: t.y } : { x: t.x, y: t.y - sign * 0.55 }; // near-side point the body snaps to first
  const from = { x: s.x, y: s.y };
  const nl = Math.hypot(to.x - from.x, to.y - from.y);
  const speed = Math.hypot(s.vx, s.vy);
  const isFast = (vx, vy, sp = Math.hypot(vx, vy)) => sp >= CONFIG.VAULT_FAST_SPEED_FRAC * CONFIG.SURVIVOR_SPEED && nl > 0 &&
    (vx * (to.x - from.x) + vy * (to.y - from.y)) / (sp * nl) >= Math.cos(CONFIG.VAULT_FAST_ANGLE_DEG * Math.PI / 180);
  // the body stops at the sill a moment before the key press: a run that just ended still counts
  const fast = (isFast(s.vx, s.vy) || (s.fastV && now - s.fastV.t <= CONFIG.VAULT_MOMENTUM_TIME && isFast(s.fastV.vx, s.fastV.vy))) &&
    (s.runup ?? 0) + Math.hypot(sill.x - from.x, sill.y - from.y) >= CONFIG.VAULT_FAST_RUNUP; // DBD: a fast vault needs a run-up, not a dash round the corner
  const kind = pal ? (s.shift ? 'fast' : 'slow') : fast ? 'fast' : speed <= s.walkSpeed * (now < s.hasteUntil ? CONFIG.HASTE_MULT : 1) + 1e-6 ? 'slow' : 'medium'; // a hasted walk is still a walk
  const time = pal ? (kind === 'fast' ? CONFIG.PALLET_VAULT_TIME_FAST : CONFIG.PALLET_VAULT_TIME_SLOW)
    : { fast: CONFIG.VAULT_TIME_FAST, medium: CONFIG.VAULT_TIME_MEDIUM, slow: CONFIG.VAULT_TIME_SLOW }[kind];
  // approach to the sill at running (fast) or current/walking pace, then the fixed crossing time
  const sillAt = now + Math.hypot(sill.x - from.x, sill.y - from.y) / (kind === 'fast' ? CONFIG.SURVIVOR_SPEED : Math.max(speed, s.walkSpeed));
  return { from, to, start: now, sillAt, until: sillAt + time, sill, key: t.key, kind, pallet: pal };
}

export function updateSurvivor(s, input, map, ws, now, dt, busy = null) {
  s.running = false; s.shift = !!input.run; // a pallet vault is fast on Shift alone
  if (s.locker) return; // updateLocker holds the body
  if (s.drop) { s.vx = 0; s.vy = 0; s.spd = 0; return; } // dropping a pallet: input ignored
  if (s.vault) {
    if (now >= s.vault.until) {
      s.x = s.vault.to.x; s.y = s.vault.to.y;
      if (!s.vault.pallet) recordSurvivorVault(ws, s.vault.key, now);
      s.vault = null;
    } else {
      const v = s.vault, k = CONFIG.VAULT_HOLD, [a, b, u] = now < v.sillAt ? [v.from, v.sill, (now - v.start) / (v.sillAt - v.start)] : [v.sill, v.to, Math.max(0, ((now - v.sillAt) / (v.until - v.sillAt) - k) / (1 - k))]; // DBD: the body waits at the sill for VAULT_HOLD of the vault, then goes through (same time, a hittable spot)
      s.x = a.x + (b.x - a.x) * u; s.y = a.y + (b.y - a.y) * u;
    }
    return;
  }
  if (input.vault) {
    s.vault = vaultPlan(s, map, ws, now, busy);
    if (s.vault) { const v = s.vault, m = Math.hypot(v.to.x - v.from.x, v.to.y - v.from.y); if (m > 1e-9) s.dir = { x: (v.to.x - v.from.x) / m, y: (v.to.y - v.from.y) / m }; return; } // faces the jump, as in DBD
  }
  const len = Math.hypot(input.dx, input.dy);
  const sp = len ? (input.run ? CONFIG.SURVIVOR_SPEED : s.walkSpeed) * (now < s.hasteUntil ? CONFIG.HASTE_MULT : 1) : 0; // haste speeds up walking too
  // inertia on the intended speed `spd` only: direction follows the keys at once, a sharp turn cuts it by (1 + cos) / 2;
  // walls don't cut it (the body slides along them), they only change the real velocity vx/vy below
  const ux = len ? input.dx / len : s.dir.x, uy = len ? input.dy / len : s.dir.y;
  const base = s.spd * (1 + s.dir.x * ux + s.dir.y * uy) / 2;
  const v = base < sp ? Math.min(sp, base + CONFIG.SURVIVOR_SPEED / CONFIG.SURVIVOR_ACCEL_TIME * dt)
    : Math.max(sp, base - CONFIG.SURVIVOR_SPEED / CONFIG.SURVIVOR_STOP_TIME * dt);
  s.spd = v;
  s.running = !!input.run && len > 0;
  const turned = s.dir.x * ux + s.dir.y * uy < 0.5; // > 60 degrees: a new run-up starts
  if (len) s.dir = { x: ux, y: uy };
  const p = moveWithCollision(map, s, ux * v * dt, uy * v * dt, CONFIG.ENTITY_RADIUS);
  const mx = p.x - s.x, my = p.y - s.y;
  s.stride += Math.hypot(mx, my); s.x = p.x; s.y = p.y;
  s.runup = s.running ? (turned ? 0 : s.runup ?? 0) + Math.hypot(mx, my) : 0;
  s.vx = mx / dt; s.vy = my / dt;
  if (Math.hypot(s.vx, s.vy) >= CONFIG.VAULT_FAST_SPEED_FRAC * CONFIG.SURVIVOR_SPEED) s.fastV = { vx: s.vx, vy: s.vy, t: now };
}

// E by a locker's door climbs in (walking: LOCKER_ENTER_SLOW, quiet; running: LOCKER_ENTER_FAST, loud), E inside climbs out in front of the door (with Shift: LOCKER_EXIT_FAST, loud).
// Returns 'lockerIn' | 'lockerOut' when that phase ends, else null.
export function updateLocker(sv, input, map, now) {
  const press = !!input.interact && !sv.eHeld, L = sv.locker;
  if (!L) {
    if (!press || sv.vault || sv.drop || sv.action) return null;
    const door = (q) => Math.hypot(q.x + q.face.x - sv.x, q.y + q.face.y - sv.y); // side-by-side lockers: the one whose door he stands at; near the door spot also counts (the corner one's exit tile is 1.41 out)
    const l = map.lockers.filter((q) => (Math.hypot(q.x - sv.x, q.y - sv.y) <= CONFIG.CHEST_REACH || door(q) <= 0.5) && (sv.x - q.x) * q.face.x + (sv.y - q.y) * q.face.y > 0).sort((a, b) => door(a) - door(b))[0];
    if (!l) return null;
    const fast = !!sv.fastV && now - sv.fastV.t <= CONFIG.VAULT_MOMENTUM_TIME; // a run that just ended at the door still counts, as for a vault
    sv.locker = { id: l.id, phase: 'enter', start: now, until: now + (fast ? CONFIG.LOCKER_ENTER_FAST : CONFIG.LOCKER_ENTER_SLOW), fast };
  }
  const k = sv.locker;
  sv.eHeld = !!input.interact; sv.vx = sv.vy = sv.spd = 0;
  if (k.phase === 'in') { if (press) Object.assign(k, { phase: 'exit', start: now, until: now + (input.run ? CONFIG.LOCKER_EXIT_FAST : CONFIG.LOCKER_EXIT), fast: !!input.run }); return null; }
  if (now < k.until - 1e-6) return null;
  if (k.phase === 'exit') { sv.locker = null; return 'lockerOut'; }
  const l = map.lockers.find((q) => q.id === k.id);
  k.phase = 'in'; sv.x = l.x + Math.sign(l.face.x); sv.y = l.y + Math.sign(l.face.y); // he climbs out right here: the tile in front (the corner one: the diagonal tile, clear of its neighbours)
  return 'lockerIn';
}

// Hold E on a closed chest (CHEST_TIME) or hold H when hurt with a medkit (HEAL_TIME); a fresh E press picks up a ground item.
// world = { chests, ground, rng }. Returns what finished this tick: 'chest' | 'heal' | 'pickup' | null.
export function updateAction(sv, input, world, now) {
  const { chests, ground, rng, perks = new Set() } = world;
  const canHeal = () => sv.hits === 1 && (sv.item?.kind === 'medkit' || perks.has('selfHeal'));
  const healTime = () => sv.item?.kind === 'medkit' ? CONFIG.HEAL_TIME[sv.item.rarity ?? 0] : CONFIG.SELF_HEAL_TIME;
  const press = !!input.interact && !sv.eHeld;
  sv.eHeld = !!input.interact;
  if (!input.interact) sv.eLatch = false;
  const reach = (o) => Math.hypot(o.x - sv.x, o.y - sv.y) <= CONFIG.CHEST_REACH;
  const nearest = (list, f) => list.filter((o) => f(o) && reach(o)).sort((a, b) => Math.hypot(a.x - sv.x, a.y - sv.y) - Math.hypot(b.x - sv.x, b.y - sv.y))[0];
  const still = !(input.vault || sv.vault || sv.drop), idle = still && !(input.dx || input.dy); // H held wins over the movement keys (healing roots you, DBD)
  const a = sv.action;
  if (a) {
    const chest = a.kind === 'chest' && chests.find((c) => c.id === a.chestId);
    const ok = chest ? idle && input.interact && !chest.opened && reach(chest) : still && input.heal && canHeal();
    if (!ok) { if (!chest) sv.healFrac = Math.min(1, (now - a.start) / a.time); sv.action = null; return null; } // DBD: a heal let go keeps its progress
    if (now - a.start < a.time - 1e-6) return null;
    sv.action = null;
    if (!chest) { sv.hits = 0; sv.healFrac = 0; if (sv.item?.kind === 'medkit') sv.item = null; return 'heal'; }
    chest.opened = true; sv.eLatch = true;
    if (sv.item) ground.push({ x: chest.x + 0.4, y: chest.y + 0.4, item: sv.item });
    const kind = CONFIG.ITEMS[Math.floor(rng() * CONFIG.ITEMS.length)];
    const odds = perks.has('treasure') ? CONFIG.TREASURE_RARITY_ODDS : CONFIG.ITEM_RARITY_ODDS, roll = rng();
    const rarity = roll < odds[0] ? 0 : roll < odds[0] + odds[1] ? 1 : 2;
    sv.item = { kind, rarity, charges: CONFIG.ITEM_CHARGES[kind][rarity] };
    return 'chest';
  }
  if (input.heal && still && canHeal()) { sv.action = { kind: 'heal', start: now - (sv.healFrac ?? 0) * healTime(), time: healTime() }; return null; }
  if (!idle) return null;
  if (press) {
    const g = nearest(ground, () => true);
    if (g) { [g.item, sv.item] = [sv.item, g.item]; if (!g.item) ground.splice(ground.indexOf(g), 1); sv.eLatch = true; return 'pickup'; }
  }
  const chest = input.interact && !sv.eLatch && nearest(chests, (c) => !c.opened);
  if (chest) sv.action = { kind: 'chest', chestId: chest.id, start: now, time: CONFIG.CHEST_TIME };
  return null;
}
