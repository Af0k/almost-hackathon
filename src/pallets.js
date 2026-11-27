import { CONFIG } from './config.js';
import { isHoriz, tileNear } from './map.js';

// Space next to a standing pallet drops it: tile 'P' -> 'D'. A hunter in the zone is stunned (lunge and break cancelled);
// bodies sitting on the tile are then pushed away from the other body, so the hunter stays on his side. Returns true if a pallet fell.
export function dropPallet(s) {
  const sv = s.survivor, h = s.hunter, r = CONFIG.ENTITY_RADIUS;
  const p = tileNear(s.map, sv, 'P', CONFIG.PALLET_REACH);
  if (!p) return false;
  const tx = Math.floor(p.x), ty = Math.floor(p.y);
  s.map.tiles[ty][tx] = 'D';
  if (Math.max(Math.abs(h.x - p.x), Math.abs(h.y - p.y)) <= CONFIG.PALLET_STUN_RADIUS) {
    h.stunUntil = s.now + CONFIG.PALLET_STUN_TIME; h.lunge = null; h.breaking = null; h.breakUntil = null;
    s.events.push({ type: 'palletStun' });
  }
  const horiz = isHoriz(s.map, tx, ty);
  for (const [b, o] of [[h, sv], [sv, h]]) {
    if (Math.abs(b.x - p.x) >= 0.5 + r || Math.abs(b.y - p.y) >= 0.5 + r) continue;
    const k = horiz ? 'x' : 'y', side = o[k] !== b[k] ? Math.sign(b[k] - o[k]) : Math.sign(b[k] - p[k]) || 1;
    b[k] = p[k] + side * (0.5 + r + 0.01);
  }
  s.events.push({ type: 'palletDrop' });
  return true;
}
