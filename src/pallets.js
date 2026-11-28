import { CONFIG } from './config.js';
import { isHoriz, tileNear, moveWithCollision } from './map.js';

// Space next to a standing pallet starts the drop (PALLET_DROP_TIME, the survivor is busy). Returns true if it started.
export function dropPallet(s) {
  const p = tileNear(s.map, s.survivor, 'P', CONFIG.PALLET_REACH);
  if (!p) return false;
  const sv = s.survivor, k = isHoriz(s.map, Math.floor(p.x), Math.floor(p.y)) ? 'x' : 'y', o = k === 'x' ? 'y' : 'x';
  const vk = k === 'x' ? sv.vx ?? 0 : sv.vy ?? 0, clear = 0.5 + CONFIG.ENTITY_RADIUS + 0.01;
  // running through the gap: pulled across to the side of motion, the pallet falls behind (never in front)
  const side = Math.abs(vk) > 0.25 * CONFIG.SURVIVOR_WALK_SPEED ? Math.sign(vk) : Math.sign(sv[k] - p[k]);
  const to = side * (sv[k] - p[k]) >= clear ? { x: sv.x, y: sv.y } // already clear on that side: stays put
    : { [k]: p[k] + side * clear, [o]: Math.min(p[o] + 0.5 - CONFIG.ENTITY_RADIUS, Math.max(p[o] - 0.5 + CONFIG.ENTITY_RADIUS, sv[o])) }; // fits the gap: no wall clip
  sv.drop = { x: p.x, y: p.y, side, from: { x: sv.x, y: sv.y }, to, start: s.now, until: s.now + CONFIG.PALLET_DROP_TIME, fell: false };
  return true;
}

// Each tick: at half of the drop the pallet lands, then the survivor is free at the end.
export function updateDrop(s) {
  checkLinger(s);
  const d = s.survivor.drop;
  if (!d) return;
  const t = Math.min(1, (s.now - d.start) / (CONFIG.PALLET_DROP_TIME / 2)); // the pull is done by landing
  if (d.to) { s.survivor.x = d.from.x + (d.to.x - d.from.x) * t; s.survivor.y = d.from.y + (d.to.y - d.from.y) * t; }
  if (!d.fell && s.now >= d.start + CONFIG.PALLET_DROP_TIME / 2 - 1e-9) { d.fell = true; landPallet(s, d); }
  if (s.now >= d.until - 1e-9) s.survivor.drop = null;
}

// A freshly landed pallet stays live PALLET_LINGER: stuns a hunter who walks or lunges into its zone. Returns true if stunned.
export function checkLinger(s) {
  const l = s.linger, hit = !!l && s.now < l.until && stun(s, l);
  if (l && (s.now >= l.until || hit)) s.linger = null;
  return hit;
}

// Stuns a hunter in the zone unless he is on the dropping survivor's side of the pallet. Returns true if stunned.
function stun(s, p) {
  const h = s.hunter, k = isHoriz(s.map, Math.floor(p.x), Math.floor(p.y)) ? 'x' : 'y';
  if (Math.max(Math.abs(h.x - p.x), Math.abs(h.y - p.y)) > CONFIG.PALLET_STUN_RADIUS) return false;
  if (Math.sign(h[k] - p[k]) === p.side) return false; // line (sign 0) never equals a side of +-1; undefined side never matches
  h.stunUntil = s.now + CONFIG.PALLET_STUN_TIME; h.lunge = null; h.breaking = null; h.breakUntil = null;
  s.events.push({ type: 'palletStun' });
  return true;
}

// Tile 'P' -> 'D'. A hunter in the zone is stunned (lunge and break cancelled);
// bodies sitting on the tile are then pushed away from the other body, so the hunter stays on his side.
export function landPallet(s, p) {
  const sv = s.survivor, h = s.hunter, r = CONFIG.ENTITY_RADIUS;
  const tx = Math.floor(p.x), ty = Math.floor(p.y);
  s.map.tiles[ty][tx] = 'D';
  if (!stun(s, p)) s.linger = { x: p.x, y: p.y, side: p.side, until: s.now + CONFIG.PALLET_LINGER };
  const horiz = isHoriz(s.map, tx, ty);
  for (const [b, o] of [[h, sv], [sv, h]]) {
    if (Math.abs(b.x - p.x) >= 0.5 + r || Math.abs(b.y - p.y) >= 0.5 + r) continue;
    const k = horiz ? 'x' : 'y', side = Math.sign(b[k] - p[k]) || Math.sign(b[k] - o[k]) || 1; // a body keeps its own side
    b[k] = p[k] + side * (0.5 + r + 0.01);
  }
  const k = horiz ? 'x' : 'y', gap = Math.hypot(h.x - sv.x, h.y - sv.y);
  if (gap < 2 * r) { // a hunter on the dropper's side steps off the survivor pulled onto him
    const side = Math.sign(h[k] - sv[k]) || Math.sign(h[k] - p[k]) || 1, d = sv[k] + side * (2 * r + 0.01) - h[k];
    Object.assign(h, moveWithCollision(s.map, h, k === 'x' ? d : 0, k === 'y' ? d : 0, r));
  }
  s.events.push({ type: 'palletDrop' });
}
