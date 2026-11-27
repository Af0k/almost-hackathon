import { isLockedForSurvivor } from './windows.js';
import { CONFIG } from './config.js';
import { visibilityPolygon } from './vision.js';

const PALETTE = { shadow: 'rgba(0,0,0,0.72)', light: 'rgba(255,40,30,' };

const ITEM_COLOR = { medkit: '#e8e8e8', flashlight: '#ffe27a', toolbox: '#c0632b' };
const ITEM_HUD = {
  medkit: () => 'аптечка — тримай H, щоб лікуватися',
  flashlight: (i) => `ліхтар — тримай F, світи на мисливця (заряд ${Math.ceil(i.charges / CONFIG.FLASH_BLIND_AFTER - 1e-6)})`,
  toolbox: (i) => `інструменти (${i.charges}) — кнопка в редакторі`,
};

// Top-left corner of the visible area in tiles: centred on the survivor, clamped to the map (centred if the map is smaller).
export function camera(sv, map, viewW, viewH) {
  const axis = (p, view, size) => (size <= view ? (size - view) / 2 : Math.max(0, Math.min(p - view / 2, size - view)));
  return { x: axis(sv.x, viewW, map.w), y: axis(sv.y, viewH, map.h) };
}

export function render(ctx, s, view = {}) {
  const { canvas } = ctx, m = s.map, T = CONFIG.TILE_PX;
  const cam = camera(s.survivor, m, canvas.width / T, canvas.height / T);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save(); ctx.translate(-cam.x * T, -cam.y * T);
  const fill = (c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x * T, y * T, w * T, h * T); };
  const dot = (c, x, y, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x * T, y * T, r * T, 0, 7); ctx.fill(); };

  m.tiles.forEach((row, y) => row.forEach((c, x) => {
    if (x + 1 < cam.x || y + 1 < cam.y || x > cam.x + canvas.width / T || y > cam.y + canvas.height / T) return;
    fill(c === '#' ? '#3a3f4f' : '#1d212b', x, y);
    if (c === 'C') {
      const o = s.chests.find((q) => Math.floor(q.x) === x && Math.floor(q.y) === y)?.opened;
      fill(o ? '#4a3a22' : '#b9873a', x + 0.2, y + 0.3, 0.6, 0.4);
    }
    if (c === 'W') {
      const locked = isLockedForSurvivor(s.windows, `${x},${y}`, s.now);
      fill(locked ? '#b03030' : '#4aa3c9', x + 0.15, y + 0.15, 0.7, 0.7);
    }
  }));

  const e = m.exit;
  fill(s.exitOpen ? '#6bd68a' : '#6b3030', e.x - 0.5, e.y - 0.5);

  for (const g of s.gens) {
    fill(g.fixed ? '#6bd68a' : '#e0a030', g.x - 0.4, g.y - 0.4, 0.8, 0.8);
    ctx.fillStyle = '#000'; ctx.font = `${T * 0.4}px sans-serif`; ctx.textAlign = 'center';
    ctx.fillText(g.fixed ? 'OK' : '!', g.x * T, (g.y + 0.15) * T);
    for (let i = 0; i < g.breaks; i++) dot('#ff6b6b', g.x - 0.3 + i * 0.3, g.y - 0.55, 0.1);
    for (let i = 0; i < CONFIG.GEN_STAGES; i++) dot(i < g.stage ? (g.regressing ? '#ff3030' : '#6bd68a') : (g.regressing ? '#661818' : '#555'), g.x - 0.3 + i * 0.3, g.y + 0.65, 0.1);
  }

  const sv = s.survivor, h = s.hunter, V = CONFIG.VISION_RADIUS;
  const poly = visibilityPolygon(m, sv, V, CONFIG.VISION_RAYS);
  const trace = (pts) => { ctx.moveTo(pts[0].x * T, pts[0].y * T); for (const p of pts) ctx.lineTo(p.x * T, p.y * T); ctx.closePath(); };
  ctx.fillStyle = PALETTE.shadow;
  ctx.beginPath(); ctx.rect(cam.x * T, cam.y * T, canvas.width, canvas.height); trace(poly); ctx.fill('evenodd');
  ctx.save();
  ctx.beginPath(); trace(poly); ctx.clip();
  const vg = ctx.createRadialGradient(sv.x * T, sv.y * T, V * T * 0.5, sv.x * T, sv.y * T, V * T);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
  ctx.fillStyle = vg; ctx.fillRect(cam.x * T, cam.y * T, canvas.width, canvas.height);
  for (const b of s.blood ?? []) {
    const k = 1 - (s.now - b.t) / CONFIG.BLOOD_FADE;
    ctx.fillStyle = `rgba(${Math.round(60 + 80 * k)},0,0,${k})`;
    ctx.beginPath(); ctx.arc(b.x * T, b.y * T, 0.12 * T, 0, 7); ctx.fill();
  }
  for (const g of s.ground) { fill(ITEM_COLOR[g.item.kind], g.x - 0.15, g.y - 0.15, 0.3, 0.3); }
  if (sv.flashOn) {
    const half = (CONFIG.FLASH_HALF_ANGLE_DEG * Math.PI) / 180, R = CONFIG.FLASH_RANGE, a = Math.atan2(sv.dir.y, sv.dir.x);
    const fg = ctx.createRadialGradient(sv.x * T, sv.y * T, 0, sv.x * T, sv.y * T, R * T);
    fg.addColorStop(0, 'rgba(255,240,170,0.6)'); fg.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = fg; ctx.beginPath(); trace([sv, ...visibilityPolygon(m, sv, R, 24, a - half, 2 * half)]); ctx.fill();
  }
  for (const n of s.noises) {
    const age = s.now - n.t;
    if (n.radius === Infinity || age > 2) continue;
    ctx.strokeStyle = `rgba(255,255,255,${1 - age / 2})`;
    ctx.beginPath(); ctx.arc(n.x * T, n.y * T, Math.min(n.radius, 1 + age * 4) * T, 0, 7); ctx.stroke();
  }

  const sp = (CONFIG.HUNTER_LIGHT_SPREAD_DEG * Math.PI) / 180, L = CONFIG.LUNGE_RANGE;
  const cone = [h, ...visibilityPolygon(m, h, L, 24, Math.atan2(h.dir.y, h.dir.x) - sp / 2, sp)];
  const lg = ctx.createRadialGradient(h.x * T, h.y * T, 0, h.x * T, h.y * T, L * T);
  lg.addColorStop(0, PALETTE.light + '0.55)'); lg.addColorStop(1, PALETTE.light + '0)');
  ctx.fillStyle = lg; ctx.beginPath(); trace(cone); ctx.fill();
  dot(s.now < h.blindUntil ? '#8a7f7f' : '#c0392b', s.hunter.x, s.hunter.y, CONFIG.ENTITY_RADIUS + 0.05);
  if (view.debug) { ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(s.hunter.state, s.hunter.x * T, (s.hunter.y - 0.5) * T); }

  ctx.restore();
  if (s.now < sv.hasteUntil) { ctx.globalAlpha = 0.4; dot('#ffd27a', sv.x - 0.4, sv.y, 0.3); dot('#ffd27a', sv.x - 0.8, sv.y, 0.25); ctx.globalAlpha = 1; }
  dot(sv.hits ? '#ff9a5a' : '#6bd68a', sv.x, sv.y, CONFIG.ENTITY_RADIUS);
  ctx.restore();

  const d = Math.hypot(s.hunter.x - sv.x, s.hunter.y - sv.y);
  if (d < CONFIG.TERROR_RADIUS) {
    const a = 0.6 * (1 - d / CONFIG.TERROR_RADIUS), W = canvas.width, H = canvas.height;
    const px = (sv.x - cam.x) * T, py = (sv.y - cam.y) * T;
    const g = ctx.createRadialGradient(px, py, H * 0.35, px, py, W * 0.6);
    g.addColorStop(0, 'rgba(200,0,0,0)'); g.addColorStop(1, `rgba(200,0,0,${a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  if (sv.action) {
    const k = (s.now - sv.action.start) / (sv.action.kind === 'chest' ? CONFIG.CHEST_TIME : CONFIG.HEAL_TIME);
    const px = (sv.x - cam.x) * T, py = (sv.y - cam.y - 0.8) * T;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(px, py, 10, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#6bd68a'; ctx.beginPath(); ctx.arc(px, py, 10, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, k)); ctx.stroke(); ctx.lineWidth = 1;
  }
  ctx.fillStyle = '#fff'; ctx.font = '18px sans-serif'; ctx.textAlign = 'left';
  const it = sv.item;
  ctx.fillText(`Предмет: ${it ? ITEM_HUD[it.kind](it) : '—'}`, 10, 48);
  const nearChest = s.chests.some((c) => !c.opened && Math.hypot(c.x - sv.x, c.y - sv.y) <= CONFIG.CHEST_REACH);
  if (s.ground.some((g) => Math.hypot(g.x - sv.x, g.y - sv.y) <= CONFIG.CHEST_REACH)) ctx.fillText('E: підняти предмет', 10, 72);
  else if (nearChest) ctx.fillText('Тримай E: відкрити', 10, 72);
  ctx.fillText(`Генератори: ${s.gens.filter((g) => g.fixed).length}/${CONFIG.GENS_REQUIRED}`, 10, 24);
}
