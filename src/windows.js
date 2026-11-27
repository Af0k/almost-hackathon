import { CONFIG } from './config.js';

export const createWindowState = () => new Map();

export function recordSurvivorVault(ws, key, now) {
  const ts = (ws.get(key) ?? []).filter((t) => now - t <= CONFIG.WINDOW_VAULT_WINDOW);
  ts.push(now);
  ws.set(key, ts);
}

// Pruned on record, so >= LIMIT entries means the limit was hit at the newest one.
export function isLockedForSurvivor(ws, key, now) {
  const ts = ws.get(key) ?? [];
  return ts.length >= CONFIG.WINDOW_VAULT_LIMIT && now < ts[ts.length - 1] + CONFIG.WINDOW_LOCK_TIME;
}
