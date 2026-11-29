import { CONFIG } from './config.js';
import { tileNear } from './map.js';
import { vaultPlan, palletKey } from './survivor.js';

const VAULT = { fast: 'швидкий', medium: 'середній', slow: 'повільний' };

// Context action hints for the HUD, in display order.
export function hints(s) {
  const sv = s.survivor, out = [];
  if (!sv.vault && !sv.drop) {
    if (tileNear(s.map, sv, 'P', CONFIG.PALLET_REACH)) out.push('Пробіл — скинути палету');
    else { const v = vaultPlan(sv, s.map, s.windows, s.now, palletKey(s.hunter?.breaking)); if (v) out.push(`Пробіл — ${VAULT[v.kind]} перелаз`); }
  }
  const reach = (o) => Math.hypot(o.x - sv.x, o.y - sv.y) <= CONFIG.CHEST_REACH;
  if (s.gens.some((g) => !g.fixed && Math.hypot(g.x - sv.x, g.y - sv.y) <= CONFIG.GEN_REACH)) out.push('E — лагодити генератор'); // E opens it first (main.js)
  else if (s.ground.some(reach)) out.push('E — підняти');
  else if (s.chests.some((c) => !c.opened && reach(c))) out.push('E — відкрити сундук');
  if (s.hatch?.open && !sv.jump && reach(s.hatch)) out.push('E — стрибнути в люк');
  if (s.powered && (s.gates ?? []).some((g) => g.slideStart == null && g.lever && reach(g.lever))) out.push('E (тримати) — відчинити ворота');
  if (sv.locker?.phase === 'in') out.push('E — вилізти з шафи');
  else if (!sv.locker && s.map.lockers.some((l) => reach(l) && (sv.x - l.x) * l.face.x + (sv.y - l.y) * l.face.y > 0)) out.push('E — сховатися в шафу');
  if (sv.hits === 1 && (sv.item?.kind === 'medkit' || s.perks.has('selfHeal'))) out.push('ПКМ / H — лікуватися');
  if (sv.item?.kind === 'flashlight') out.push('ПКМ / F — ліхтар');
  return out;
}
