import { CONFIG } from './config.js';

export const createWindowState = () => new Map();

// The vault list is cleared when the window locks; the lock end lives on the array as `lockUntil`.
export function recordSurvivorVault(ws, key, now) {
  if (ws.noBlock) return; // ?noblock sandbox: windows never block
  const old = ws.get(key) ?? [];
  const ts = old.filter((t) => now - t <= CONFIG.WINDOW_VAULT_WINDOW);
  ts.lockUntil = old.lockUntil ?? 0;
  ts.push(now);
  if (ts.length >= CONFIG.WINDOW_VAULT_LIMIT) { ts.length = 0; ts.lockUntil = now + CONFIG.WINDOW_LOCK_TIME; }
  ws.set(key, ts);
}

export const isLockedForSurvivor = (ws, key, now) => now < (ws.get(key)?.lockUntil ?? 0);
