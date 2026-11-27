import { CONFIG } from './config.js';
import { isSolid, moveWithCollision } from './map.js';
import { isLockedForSurvivor, recordSurvivorVault } from './windows.js';

export const createSurvivor = (spawn) => ({ x: spawn.x, y: spawn.y, hits: 0, hasteUntil: 0, vault: null, running: false });

export function hitSurvivor(s, now) {
  s.hits++;
  if (s.hits === 1) s.hasteUntil = now + CONFIG.HASTE_TIME;
  return s.hits >= CONFIG.MAX_HITS ? 'down' : 'injured';
}

const floor = (map, x, y) => !isSolid(map, x, y) && map.tiles[y][x] !== 'W';

function startVault(s, map, ws, now) {
  const w = map.windows.find((w) => Math.hypot(w.x - s.x, w.y - s.y) <= 0.8);
  if (!w || isLockedForSurvivor(ws, w.key, now)) return;
  const tx = Math.floor(w.x), ty = Math.floor(w.y);
  const horiz = floor(map, tx - 1, ty) && floor(map, tx + 1, ty);
  const sign = (horiz ? s.x < w.x : s.y < w.y) ? 1 : -1;
  const to = horiz ? { x: w.x + sign, y: w.y } : { x: w.x, y: w.y + sign };
  s.vault = { to, until: now + CONFIG.VAULT_TIME_SURVIVOR, key: w.key };
}

export function updateSurvivor(s, input, map, ws, now, dt) {
  s.running = false;
  if (s.vault) {
    if (now >= s.vault.until) {
      s.x = s.vault.to.x; s.y = s.vault.to.y;
      recordSurvivorVault(ws, s.vault.key, now);
      s.vault = null;
    }
    return;
  }
  if (input.vault) { startVault(s, map, ws, now); if (s.vault) return; }
  const len = Math.hypot(input.dx, input.dy);
  if (!len) return;
  const speed = input.walk ? CONFIG.SURVIVOR_WALK_SPEED
    : CONFIG.SURVIVOR_SPEED * (now < s.hasteUntil ? CONFIG.HASTE_MULT : 1);
  s.running = !input.walk;
  const p = moveWithCollision(map, s, (input.dx / len) * speed * dt, (input.dy / len) * speed * dt, CONFIG.ENTITY_RADIUS);
  s.x = p.x; s.y = p.y;
}
