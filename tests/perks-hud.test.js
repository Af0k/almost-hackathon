import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMap } from '../src/map.js';
import { CONFIG } from '../src/config.js';
import { createGame } from '../src/game.js';
import { render } from '../src/render.js';
import { MAP_ROWS } from '../src/map-data.js';

test('4 perks per match, drawn bottom-right as a diamond: top, left, right, bottom', () => {
  assert.equal(CONFIG.PERKS_PER_MATCH, 4);
  const icons = { Сп: 0, ТШ: 0, Нл: 0, Тх: 0 }, at = {};
  const ctx = new Proxy({ canvas: { width: 960, height: 640 } }, { get: (o, k) => k in o ? o[k] : k === 'createRadialGradient' || k === 'measureText' ? () => ({ addColorStop() {}, width: 10 }) : k === 'fillText' ? (t, x, y) => { if (t in icons) at[t] = [x, y]; } : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  const g = createGame({ map: parseMap(MAP_ROWS), tasks: [{ id: 't', buggy: 'b', level: 1 }], perks: ['sprint', 'quietVault', 'debugger', 'technician'], rng: () => 0.5 });
  g.quietVaultAt = g.now; // quietVault on cooldown: its label shifts up for the seconds
  render(ctx, g, {});
  const [top, left, right, bottom] = [at.Сп, at.ТШ, at.Нл, at.Тх];
  assert.ok(left[0] < top[0] && top[0] < right[0] && top[0] === bottom[0]);
  assert.ok(top[1] < right[1] && right[1] < bottom[1] && Math.abs(left[1] - right[1]) <= 4);
  assert.ok(right[0] < 960 && bottom[1] < 640);
});

test('perk names are written out beside the icons; one on cooldown shows its seconds', () => {
  const said = [];
  const ctx = new Proxy({ canvas: { width: 960, height: 640 } }, { get: (o, k) => k in o ? o[k] : k === 'createRadialGradient' || k === 'measureText' ? () => ({ addColorStop() {}, width: 10 }) : k === 'fillText' ? (t) => said.push(String(t)) : () => {}, set: (o, k, v) => { o[k] = v; return true; } });
  const g = createGame({ map: parseMap(MAP_ROWS), tasks: [{ id: 't', buggy: 'b', level: 1 }], perks: ['sprint', 'quietVault'], rng: () => 0.5 });
  g.quietVaultAt = g.now;
  render(ctx, g, {});
  assert.ok(said.includes('Спринт'), said.join('|'));
  assert.ok(said.includes(`Тихо й швидко ${Math.ceil(CONFIG.QUIET_VAULT_COOLDOWN)} с`), said.join('|'));
});
