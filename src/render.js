import { isLockedForSurvivor } from './windows.js';
import { isHoriz, solidRects, lockerGeom } from './map.js';
import { CONFIG } from './config.js';
import { hunterPresent, flashHalf } from './game.js';
import { hints } from './hints.js';
import { visibilityPolygon, peekPolygons } from './vision.js';
import { PERKS } from './ui.js';

const PALETTE = {
  shadow: 'rgba(3,4,10,0.76)', light: 'rgba(255,50,40,', floor: '#1a1f29', grid: '#222836', wall: '#2f3646', wallTop: '#4a5368',
  amber: '#e0a030', bone: '#d9d2c0', teal: '#5fc3b4', good: '#6bd68a', blood: '#9b1c1c', hunter: '#2a1418', hunterEdge: '#7a1f1f', cursor: '#ff3b30',
  scratch: ['#050505', '#c01818', '#ff9a1a'], // black, red, glowing orange
};
const FONT = '"Bahnschrift", "Segoe UI", system-ui, sans-serif';
const HIT_FLASH = 0.3, SPLAT_TIME = 0.6;
const SPLAT = [0.3, 1.1, 1.9, 2.6, 3.5, 4.2, 5.0, 5.8]; // fixed angles: no Math.random in render
const SURVIVOR_HALF_W = 0.26; // the jacket's half width in drawSurvivor
const lastStride = new WeakMap(); // entity -> stride seen on the previous frame, to tell walking from standing

const RARITY = { medkit: ['звичайна', 'рідкісна', 'дуже рідкісна'], flashlight: ['звичайний', 'рідкісний', 'дуже рідкісний'], toolbox: ['звичайні', 'рідкісні', 'дуже рідкісні'] }; // agrees with the item's gender
const rar = (i) => RARITY[i.kind][i.rarity ?? 0];
const RARITY_COLOR = [null, '#5fd35f', '#b77cff']; // as in DBD (author): common white (the HUD text), rare green, very rare purple
const ITEM_HUD = {
  medkit: (i) => `аптечка (${rar(i)}) — тримай ПКМ або H, щоб лікуватися`,
  flashlight: (i) => `ліхтар (${rar(i)}) — тримай ПКМ або F, цілься мишкою в мисливця (батарея ${Math.ceil(i.charges - 1e-6)} с)`,
  toolbox: (i) => `інструменти (${rar(i)}) (${i.charges}) — кнопка в редакторі`,
};

// Top-left corner of the visible area in tiles: centred on the survivor, clamped to the map (centred if the map is smaller).
export function camera(sv, map, viewW, viewH) {
  const axis = (p, view, size) => (size <= view ? (size - view) / 2 : Math.max(0, Math.min(p - view / 2, size - view)));
  return { x: axis(sv.x, viewW, map.w), y: axis(sv.y, viewH, map.h) };
}


const moving = (e) => { const was = lastStride.get(e); lastStride.set(e, e.stride); return was !== undefined && Math.abs(e.stride - was) > 1e-6; };

function drawItem(ctx, kind, x, y, T) {
  ctx.save(); ctx.translate(x * T, y * T); ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff';
  if (kind === 'medkit') { ctx.fillStyle = '#e8e8e8'; ctx.fillRect(-7, -6, 14, 12); ctx.strokeRect(-7, -6, 14, 12); ctx.fillStyle = '#c0392b'; ctx.fillRect(-1.5, -4, 3, 8); ctx.fillRect(-4, -1.5, 8, 3); }
  else if (kind === 'flashlight') { ctx.fillStyle = '#ffe27a'; ctx.fillRect(-8, -3, 12, 6); ctx.strokeRect(-8, -3, 12, 6); ctx.fillStyle = '#8a6a1a'; ctx.fillRect(4, -5, 4, 10); }
  else { ctx.fillStyle = '#c0632b'; ctx.fillRect(-8, -5, 16, 10); ctx.strokeRect(-8, -5, 16, 10); ctx.fillStyle = '#4a2a10'; ctx.fillRect(-2, -7, 4, 3); }
  ctx.restore();
}

// Local frame: origin at the entity, +x = facing, unit = tile. hop lifts the body (vault); sway is the walk bob.
function body(ctx, e, T, hop, fn) {
  const f = e.flashOn && e.aim ? e.aim : e.dir, a = Math.atan2(f.y, f.x), z = 1 + hop * 0.6; // holding the light, the body faces the beam (movement keeps its own heading)
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse((e.x + hop * 0.5) * T, (e.y + hop * 0.5) * T + 3, 0.34 * T * (1 - hop), 0.2 * T * (1 - hop), 0, 0, 7); ctx.fill(); // a lift only offsets and shrinks the shadow
  ctx.save(); ctx.translate(e.x * T, e.y * T); ctx.rotate(a); ctx.scale(T * z, T * z); fn(); ctx.restore(); // from above a lift must not move the sprite
}

// limb = sleeve line + hand dot (local frame)
function limb(ctx, x0, y0, x1, y1, col, hand = PALETTE.bone) {
  ctx.lineCap = 'round'; ctx.strokeStyle = col; ctx.lineWidth = 0.1; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.fillStyle = hand; ctx.beginPath(); ctx.arc(x1, y1, 0.06, 0, 7); ctx.fill(); ctx.lineCap = 'butt';
}

// Survivor vault: articulated figure in the local frame (+x = facing, unit = tile). sx = sill's local x.
const lerp = (a, b, k) => a + (b - a) * k, clamp01 = (k) => Math.max(0, Math.min(1, k)), sm = (k) => { k = clamp01(k); return k * k * (3 - 2 * k); };
function seg(c, x0, y0, x1, y1, w, col) { // rounded segment with a dark outline: readable on the dark floor
  c.lineCap = 'round'; c.strokeStyle = '#0a0c12'; c.lineWidth = w + 0.05; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
  c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.lineCap = 'butt';
}
// fast: side-on flat dive; medium/slow: one crouch-hop, both hands on the sill, legs tucked
function survivorVaultPose(kind, p, sx) {
  if (kind === 'fast') { // side-on dive: long body along the sill (local y, head to the left), whole figure slides across; drawn in a body frame turned by rot about (cx, 0)
    const s = p < 0.15 ? p / 0.15 : p < 0.8 ? 1 : 1 - (p - 0.8) / 0.2, rot = -Math.PI / 2 * s, cx = 0; // the game already moves the survivor across the sill
    const toBody = ([x, y]) => { const dx = x - cx, c = Math.cos(rot), n = Math.sin(rot); return [dx * c + y * n, -dx * n + y * c]; };
    const hip = -0.02, sh = hip + 0.02 + 0.18 * s, w = sm((p - 0.07) / 0.08) * (1 - sm((p - 0.6) / 0.1)) * (1 - sm((Math.abs(sx) - 0.4) / 0.2)); // eases on and off; lets go once the sill is out of reach // hand eases onto the sill and off: no jumps
    const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], hands = [mix([sh - 0.1, -0.28], toBody([sx, 0.08]), w), mix([sh + 0.12, 0.2], toBody([cx + 0.45, 0.15]), s)]; // support hand down on the sill, the other toward the far side
    return { s, look: -rot, hip, sh, head: sh + 0.14 - 0.12 * s, hands, feet: [[hip - 0.05 - 0.2 * s, -0.1 + 0.04 * s], [hip - 0.05 - 0.2 * s, 0.1 - 0.04 * s]],
      hop: 0.3 * Math.sin(Math.PI * clamp01((p - 0.1) / 0.75)), rot, cx }; // side-on: feet..head about 0.7 (0.82 with the lift scale), fits the 0.85 opening
  }
  const s = 0.3 * Math.sin(Math.PI * clamp01(p / 0.9)); // crouch-hop: slight lean 0 = upright
  const hip = -0.02, sh = hip + 0.02 + 0.45 * s, head = sh + 0.14 + 0.06 * s;
  const w = sm(p / 0.1) * (1 - sm((p - 0.55) / 0.1)) * (1 - sm((Math.abs(sx) - 0.4) / 0.2)), hands = [-1, 1].map((y) => [lerp(sh - 0.1, sx, w), y * lerp(0.28, 0.22, w)]); // both hands ease onto the sill and off
  const tuck = Math.sin(Math.PI * p); // knees bent out to the sides while hopping
  const feet = [[hip - 0.05 - 0.15 * tuck, -0.12 - 0.12 * tuck], [hip - 0.05 - 0.15 * tuck, 0.12 + 0.12 * tuck]];
  return { hip, sh, head, hands, feet, hop: 0.12 * Math.sin(Math.PI * p) };
}
function drawFigure(c, J, jacket) {
  const pants = '#1d2a38';
  for (const [i, [fx, fy]] of J.feet.entries()) { const hy = i ? 0.09 : -0.09; seg(c, J.hip, hy, fx, fy, 0.13, pants); c.fillStyle = '#2a2018'; c.beginPath(); c.arc(fx, fy, 0.07, 0, 7); c.fill(); }
  for (const [i, [hx, hy]] of J.hands.entries()) {
    const ys = i ? 0.2 : -0.2; let dx = hx - J.sh, dy = hy - ys; const m = Math.hypot(dx, dy), r = Math.min(1, 0.62 / (m || 1)); dx *= r; dy *= r; // an arm can't stretch past 0.62
    seg(c, J.sh, ys, J.sh + dx, ys + dy, 0.1, jacket); c.fillStyle = PALETTE.bone; c.beginPath(); c.arc(J.sh + dx, ys + dy, 0.065, 0, 7); c.fill();
  }
  seg(c, J.hip, 0, J.sh, 0, 0.4, jacket); // torso, shoulders as wide as the walking body
  c.fillStyle = PALETTE.teal; c.fillRect(J.sh - 0.06, -0.12, 0.1, 0.24); // scarf at the neck
  c.lineWidth = 0.05; c.strokeStyle = '#0a0c12'; const hr = 0.15 - 0.03 * (J.s ?? 0), nl = 0.12; c.fillStyle = PALETTE.bone; c.beginPath(); c.arc(J.head, 0, hr, 0, 7); c.fill(); c.stroke();
  c.save(); c.translate(J.head, 0); c.rotate(J.look ?? 0); c.beginPath(); c.moveTo(hr - 0.01, -0.06); c.lineTo(hr - 0.01 + nl, 0); c.lineTo(hr - 0.01, 0.06); c.closePath(); c.fill(); c.restore(); // nose: facing marker
}
const vaultP = (v, now) => v && now >= v.sillAt ? Math.min(1, (now - v.sillAt) / (v.until - v.sillAt)) : null; // null: still running up to the sill
const sillBeam = (v) => { const [x, y] = v.key.split(',').map(Number); return { x: x + 0.5, y: y + 0.5 }; }; // the sill beam runs along the window tile centre line
const localX = (e, q) => (q.x - e.x) * e.dir.x + (q.y - e.y) * e.dir.y; // point's distance ahead of e along its facing

// the pull: an arm reaches up to the standing board, then drags it down as it falls
function dropArm(ctx, s, reduced, col) {
  const sv = s.survivor, d = sv.drop, a = Math.atan2(sv.dir.y, sv.dir.x), hz = isHoriz(s.map, Math.floor(d.x), Math.floor(d.y));
  const bx = Math.floor(d.x) + 0.5 + (hz ? 0 : 0.35), by = Math.floor(d.y) + 0.5 - (hz ? 0.35 : 0); // the board leans at the -y end of the gap frame
  const dx = bx - sv.x, dy = by - sv.y, m = Math.hypot(dx, dy) || 1, k = reduced ? 0.5 : (s.now - d.start) / (d.until - d.start);
  const lx = (dx * Math.cos(a) + dy * Math.sin(a)) / m, ly = (dy * Math.cos(a) - dx * Math.sin(a)) / m, e = k < 0.4 ? 0.15 + 0.4 * sm(k / 0.4) : 0.55 - 0.3 * sm((k - 0.4) / 0.6); // arm stays within human reach (<= 0.55)
  limb(ctx, 0.05, 0.12, 0.05 + lx * e, 0.12 + ly * e, col);
}

export function drawSurvivor(ctx, s, reduced, T) {
  const sv = s.survivor, v = sv.vault, hurt = sv.hits > 0, age = s.now - sv.lastHitAt;
  const walk = !reduced && moving(sv), sway = walk ? Math.sin(sv.stride * 5) * 0.05 : 0;
  const vp = vaultP(v, s.now), jacket = hurt ? '#a9786a' : '#3b6f8f';
  const J = vp !== null && survivorVaultPose(v.kind, reduced ? 0.5 : vp, localX(sv, sillBeam(v)));
  body(ctx, sv, T, J && !reduced ? J.hop : 0, () => {
    if (J) { if (J.rot) { ctx.translate(J.cx, 0); ctx.rotate(J.rot); } drawFigure(ctx, J, jacket); return; }
    if (sv.drop) dropArm(ctx, s, reduced, jacket);
    ctx.lineWidth = 0.05; ctx.strokeStyle = '#0a0c12';
    ctx.fillStyle = jacket; ctx.beginPath(); ctx.ellipse(-0.02, sway, 0.26, 0.36, 0, 0, 7); ctx.fill(); ctx.stroke(); // jacket + shoulders
    ctx.fillStyle = PALETTE.teal; ctx.fillRect(-0.2, sway - 0.08, 0.1, 0.16); // scarf tail behind
    ctx.fillStyle = PALETTE.bone; ctx.beginPath(); ctx.arc(0.1, 0, 0.17, 0, 7); ctx.fill(); ctx.stroke(); // head
    ctx.beginPath(); ctx.moveTo(0.26, -0.06); ctx.lineTo(0.38, 0); ctx.lineTo(0.26, 0.06); ctx.closePath(); ctx.fill(); // nose: facing marker
    if (hurt) {
      ctx.fillStyle = PALETTE.bone; ctx.fillRect(-0.12, sway - 0.4, 0.1, 0.3); // bandage across the shoulder
      ctx.fillStyle = PALETTE.blood; ctx.beginPath(); ctx.arc(-0.07, sway - 0.28, 0.05, 0, 7); ctx.fill();
    }
    if (age >= 0 && age < HIT_FLASH) { ctx.fillStyle = `rgba(255,255,255,${0.8 * (1 - age / HIT_FLASH)})`; ctx.beginPath(); ctx.ellipse(0, 0, 0.34, 0.38, 0, 0, 7); ctx.fill(); }
  });
  if (age >= 0 && age < SPLAT_TIME) { // blood spray around the survivor
    const k = age / SPLAT_TIME;
    ctx.fillStyle = `rgba(155,28,28,${1 - k})`;
    SPLAT.forEach((a, i) => { const r = (0.3 + 0.5 * k) * (i % 2 ? 1 : 0.7); ctx.beginPath(); ctx.arc((sv.x + Math.cos(a) * r) * T, (sv.y + Math.sin(a) * r) * T, (0.07 - 0.03 * k) * T, 0, 7); ctx.fill(); });
  }
}

// pallet board in the gap frame (x across the gap, y along the wall). k = 0: upright at the -y wall end, 0.9 x 0.3 from above;
// k -> 1: tips about that end, its footprint sweeps across the gap to the dropped 0.9 x 1.0
function drawBoard(ctx, T, k) {
  const th = (k * k) * Math.PI / 2, len = 0.3 + 0.7 * Math.sin(th), y0 = -0.5 * T, h = len * T, x0 = -0.45 * T, w = 0.9 * T; // gravity: slow start, fast fall
  ctx.fillStyle = `rgba(0,0,0,${0.4 * Math.cos(th)})`; ctx.fillRect(x0 + 0.06 * T, y0 + h, w, 0.28 * T * Math.cos(th)); // cast shadow beyond the top edge
  ctx.fillStyle = '#b9873a'; ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 2; ctx.beginPath();
  for (let i = 1; i < 5; i++) { ctx.moveTo(x0 + i * w / 5, y0); ctx.lineTo(x0 + i * w / 5, y0 + h); } // plank seams
  ctx.stroke(); ctx.strokeRect(x0, y0, w, h);
  ctx.fillStyle = 'rgba(240,205,130,0.9)'; ctx.fillRect(x0, y0 + h - 0.07 * T, w, 0.07 * T); // lighter top edge: reads in the dark
}

// dust puff where the pallet landed, t = 0..1
function drawDust(ctx, T, t) {
  if (t < 0 || t >= 1) return;
  ctx.fillStyle = `rgba(190,170,140,${0.5 * (1 - t)})`;
  for (const [dx, dy] of [[-0.4, -0.35], [0.4, -0.2], [-0.35, 0.3], [0.45, 0.38], [0, 0]]) { ctx.beginPath(); ctx.arc((dx * (0.5 + t)) * T, (dy * (0.5 + t)) * T, (0.1 + 0.2 * t) * T, 0, 7); ctx.fill(); }
}

// breaking progress: n = strikes landed so far (0-based), f = 0..1 within the current strike
const breakPhase = (b, now) => { const p = Math.min(0.999, Math.max(0, (now - b.until + CONFIG.PALLET_BREAK_TIME) / CONFIG.PALLET_BREAK_TIME)) * CONFIG.PALLET_BREAK_KICKS; return { n: Math.floor(p), f: p % 1 }; };

const leg = (ctx, y, L) => { // leg over the torso, light edge: readable in the dark
  ctx.fillStyle = PALETTE.hunter; ctx.strokeStyle = PALETTE.hunterEdge; ctx.lineWidth = 0.06;
  ctx.fillRect(0.05, y, L, 0.18); ctx.strokeRect(0.05, y, L, 0.18);
  ctx.fillStyle = '#5a4a44'; ctx.fillRect(0.05 + L - 0.04, y - 0.06, 0.16, 0.3); ctx.strokeRect(0.05 + L - 0.04, y - 0.06, 0.16, 0.3); // boot
};

// he straightens at the end. D = from..to distance; the sill is at local x = D (0.5 - p). Returns torso x/tilt and feet.
// .65-1 second leg follows and he straightens. D = from..to distance; the sill is at local x = D (0.5 - p). Returns torso x/tilt, feet, hands.
function hunterVaultPose(p, D) {
  const sill = D * (0.5 - p), k = (a, b) => sm((p - a) / (b - a));
  const tx = 0; // torso stays on the real position: the game glides him over the sill
  const a0 = lerp(tx + 0.15, sill, k(0, 0.3)), b0 = Math.min(tx + 0.15, sill - 0.35); // first foot steps onto the sill beam (world-anchored), the other stays near
  return { tx, tilt: p < 0.65 ? 0.5 : 0.5 * (1 - k(0.65, 1)), feet: [lerp(a0, tx + 0.25, k(0.6, 0.85)), lerp(b0, tx + 0.25, k(0.6, 1))] }; // no hands: he vaults on his legs, cleaver hanging
}

export function drawHunter(ctx, s, reduced, T) {
  const h = s.hunter, blind = s.now < h.blindUntil, lunge = !!h.lunge, v = h.vault;
  const walk = !reduced && moving(h), sway = walk ? Math.sin(h.stride * 4) * 0.06 : 0;
  const vp = v ? Math.min(1, (s.now - v.start) / (v.until - v.start)) : 0, vpose = v && hunterVaultPose(reduced ? (vp < 0.35 ? 0.2 : vp < 0.65 ? 0.5 : 0.85) : vp, Math.hypot(v.to.x - v.from.x, v.to.y - v.from.y)), hop = !reduced && v ? Math.sin(Math.PI * vp) * 0.1 : 0; // reduced: key poses only
  body(ctx, { x: h.x, y: h.y, dir: h.face }, T, hop, () => { // the body turns with the light
    if (v) for (const [i, fx] of vpose.feet.entries()) { const y = i ? -0.22 : 0.22; seg(ctx, vpose.tx - 0.1, y, fx, y, 0.2, PALETTE.hunter); ctx.fillStyle = '#5a4a44'; ctx.beginPath(); ctx.arc(fx, y, 0.12, 0, 7); ctx.fill(); } // legs under the torso, booted
    ctx.save();
    const f = h.breaking && breakPhase(h.breaking, s.now).f, kick = !h.breaking ? 0 : reduced ? 0.5 : f < 0.15 ? f / 0.15 : 1 - (f - 0.15) / 0.85; // breaking a pallet: a fast kick on each strike (DBD), a slow pull back
    ctx.translate(0.08 * kick, 0); // the body lurches with the kick
    if (v) { ctx.translate(vpose.tx, 0); ctx.rotate(vpose.tilt); }
    if (lunge) ctx.scale(1.45, 0.8); // stretched along h.face (= dir in a lunge)
    ctx.lineWidth = 0.05; ctx.strokeStyle = blind ? '#555' : PALETTE.hunterEdge;
    ctx.fillStyle = blind ? '#4a4545' : PALETTE.hunter;
    ctx.beginPath(); ctx.moveTo(0.3, sway); ctx.lineTo(0.12, sway - 0.5); ctx.lineTo(-0.25, sway - 0.42); ctx.lineTo(-0.42, sway); ctx.lineTo(-0.25, sway + 0.42); ctx.lineTo(0.12, sway + 0.5); ctx.closePath(); ctx.fill(); ctx.stroke(); // angular torso
    ctx.beginPath(); ctx.moveTo(0.05, sway - 0.5); ctx.lineTo(0.0, sway - 0.7); ctx.lineTo(-0.15, sway - 0.45); ctx.moveTo(0.05, sway + 0.5); ctx.lineTo(0.0, sway + 0.7); ctx.lineTo(-0.15, sway + 0.45); ctx.stroke(); // shoulder spikes
    if (reduced || blind || Math.floor(s.now * 2) % 2 === 0) { ctx.fillStyle = blind ? '#8a7f7f' : PALETTE.cursor; ctx.fillRect(0.12, -0.17, 0.26, 0.34); } // head = text cursor block
    if (h.breaking) { // leg over the torso, light edge: readable in the dark
      leg(ctx, 0.12, 0.35 + 0.55 * kick);
    }
    ctx.restore();
    // cleaver in the hand: raised during the lunge, sweeps after it, wipes clean while recovering, lowered otherwise
    // the sweep's tip reaches as far as a blow lands (author: the swing went through me, no hit): touching the survivor's side = a hit
    const t = s.now - h.recoverStart, SW = CONFIG.SWING_TIME, UP = -1.22, DOWN = 1.22, R = Math.sqrt((CONFIG.ATTACK_HIT_RANGE - SURVIVOR_HALF_W) ** 2 - 0.35 ** 2) - 0.3, K = R / 0.8; // 70 deg; K: the cleaver drawn to that length
    const swinging = !lunge && t >= 0 && t < SW && s.now < h.recoverUntil, k = swinging ? t / SW : 0;
    const wiping = !lunge && t >= SW && s.now < h.recoverUntil;
    const clean = !h.bloody || (wiping && !reduced ? Math.min(1, (t - SW) / Math.max(0.01, h.recoverUntil - h.recoverStart - SW)) : s.now >= h.recoverUntil ? 1 : 0);
    let ang = lunge ? UP : DOWN;
    if (!reduced) { if (swinging) ang = UP + (DOWN - UP) * k; else if (wiping) ang = DOWN + Math.sin(s.now * 12) * 0.4; }
    if (swinging && !reduced) { ctx.strokeStyle = `rgba(255,235,220,${0.8 * (1 - k)})`; ctx.lineWidth = 0.08; ctx.beginPath(); ctx.arc(0.3, 0.35, R, UP, ang); ctx.stroke(); }
    ctx.save(); ctx.translate(0.3, 0.35); ctx.rotate(ang); ctx.scale(K, K);
    ctx.fillStyle = '#5a3a1e'; ctx.fillRect(0, -0.04, 0.22, 0.08); // handle
    ctx.beginPath(); ctx.moveTo(0.22, -0.1); ctx.lineTo(0.7, -0.14); ctx.lineTo(0.76, 0.1); ctx.lineTo(0.22, 0.1); ctx.closePath();
    ctx.fillStyle = '#b8c0cc'; ctx.fill(); // blade, steel
    if (clean < 1) { ctx.fillStyle = `rgba(155,28,28,${1 - clean})`; ctx.fill(); } // blood fades out while wiping
    ctx.restore();
  });
  const bf = s.breakFx, bk = bf && !reduced ? (s.now - bf.t) / 0.5 : 1;
  if (bk >= 0 && bk < 1) SPLAT.forEach((a, i) => { // pallet broken: wood splinters fly
    ctx.fillStyle = `rgba(${i % 2 ? '185,135,58' : '107,74,42'},${1 - bk})`;
    const r = (0.2 + 0.9 * bk) * (i % 3 ? 1 : 0.6); ctx.save(); ctx.translate((bf.x + Math.cos(a) * r) * T, (bf.y + Math.sin(a) * r) * T); ctx.rotate(a + bk * 4); ctx.fillRect(-0.12 * T, -0.03 * T, 0.24 * T, 0.06 * T); ctx.restore();
  });
  const f = s.hitFx, fk = f && f.viaWindow ? (s.now - f.t) / 0.4 : 1;
  if (fk >= 0 && fk < 1) SPLAT.forEach((a, i) => { // window hit: glass (blue) and plank (brown) shards
    ctx.fillStyle = i % 2 ? `rgba(140,200,255,${1 - fk})` : `rgba(130,85,40,${1 - fk})`;
    const r = (0.2 + 0.7 * fk) * (i % 3 ? 1 : 0.6); ctx.save(); ctx.translate((f.x + Math.cos(a) * r) * T, (f.y + Math.sin(a) * r) * T); ctx.rotate(a + fk * 3); ctx.fillRect(-0.1 * T, -0.03 * T, 0.2 * T, 0.06 * T); ctx.restore();
  });
}

const PERK_ICON = { debugger: 'Нл', ironWill: 'ЗВ', technician: 'Тх', sprint: 'Сп', lightStep: 'ЛК', quietVault: 'ТШ', selfHeal: 'См', spineChill: 'МШ', adrenaline: 'Ад', treasure: 'ШС', codeReview: 'РК', lightFoot: 'ЛХ', pathfinder: 'Сл' };
// DBD-style perk icons, bottom-right in a diamond (1 top, 2 left, 3 right, 4 bottom): on cooldown dimmed with a sector of the time left and its seconds, ready = bright
const PERK_SLOTS = [[0, -1], [-1, 0], [1, 0], [0, 1]];
function drawPerks(ctx, s, W, H) {
  const r = 26, d = 32, ox = W - r - d - 8, oy = H - r - d - 8;
  [...s.perks].forEach((p, i) => {
    const [sx, sy] = PERK_SLOTS[i] ?? [0, 0], cx = ox + sx * d, cy = oy + sy * d;
    const [left, full] = p === 'quietVault' ? [CONFIG.QUIET_VAULT_COOLDOWN - (s.now - s.quietVaultAt), CONFIG.QUIET_VAULT_COOLDOWN]
      : p === 'sprint' || p === 'lightStep' ? [s.exhaustLeft, CONFIG.EXHAUSTION_TIME] : [0, 1];
    const cool = left > 0;
    const rhomb = () => { ctx.beginPath(); ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r, cy); ctx.closePath(); };
    ctx.fillStyle = cool ? 'rgba(10,12,18,0.85)' : 'rgba(40,34,20,0.9)'; rhomb(); ctx.fill();
    if (cool) { ctx.save(); rhomb(); ctx.clip(); ctx.fillStyle = 'rgba(200,200,200,0.25)'; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * left / full); ctx.closePath(); ctx.fill(); ctx.restore(); }
    ctx.lineWidth = 2; ctx.strokeStyle = cool ? '#555' : PALETTE.amber; rhomb(); ctx.stroke(); ctx.lineWidth = 1;
    ctx.textAlign = 'center';
    ctx.fillStyle = cool ? '#777' : PALETTE.bone; ctx.font = `bold 13px ${FONT}`; ctx.fillText(PERK_ICON[p] ?? '?', cx, cool ? cy + 1 : cy + 5);
    if (cool) { ctx.fillStyle = PALETTE.bone; ctx.font = `bold 11px ${FONT}`; ctx.fillText(Math.ceil(left), cx, cy + 14); }
    // full names beside the diamond, same order (author: the two-letter icons were hard to tell apart)
    const ny = H - 14 - (s.perks.size - 1 - i) * 18, name = (PERKS.find((q) => q[0] === p)?.[1] ?? p) + (cool ? ` ${Math.ceil(left)} с` : ''), nx = ox - d - r - 14;
    ctx.font = `bold 13px ${FONT}`; ctx.textAlign = 'right'; const w = ctx.measureText(name).width;
    ctx.fillStyle = 'rgba(10,12,18,0.7)'; ctx.fillRect(nx - w - 6, ny - 13, w + 12, 17);
    ctx.fillStyle = cool ? '#888' : PALETTE.bone; ctx.fillText(name, nx, ny);
  });
}

// DBD-style exhaustion badge: ring = time left (amber frozen while running, bone recovering), heart filled red in its lower third
function drawExhaustion(ctx, s, W) {
  if (s.exhaustLeft <= 0) return;
  const cx = W / 2, cy = 34, r = 22;
  ctx.fillStyle = 'rgba(10,12,18,0.8)'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = s.survivor.running ? PALETTE.amber : PALETTE.bone;
  ctx.beginPath(); ctx.arc(cx, cy, r - 1.5, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * s.exhaustLeft / CONFIG.EXHAUSTION_TIME); ctx.stroke();
  const heart = () => { ctx.beginPath(); ctx.moveTo(cx, cy + 6); ctx.arc(cx - 4, cy - 4, 5, Math.PI * 0.75, 0); ctx.arc(cx + 4, cy - 4, 5, Math.PI, Math.PI * 0.25); ctx.closePath(); };
  ctx.save(); heart(); ctx.clip(); ctx.fillStyle = PALETTE.blood; ctx.fillRect(cx - 10, cy + 6 - 11 / 3, 20, 11); ctx.restore();
  ctx.lineWidth = 1.5; ctx.strokeStyle = PALETTE.bone; heart(); ctx.stroke();
  ctx.fillStyle = PALETTE.bone; ctx.font = `bold 12px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(Math.ceil(s.exhaustLeft), cx, cy + 18); ctx.lineWidth = 1;
}

// pallet tile: standing = 0.9 x 0.3 upright board at one end of the gap (passable); dropped = 0.9 x 1.0 planks across the gap, cracked
export function drawPallet(ctx, s, x, y, T, reduced) {
  const m = s.map, c = m.tiles[y][x];
  const hz = isHoriz(m, x, y);
  ctx.save(); ctx.translate((x + 0.5) * T, (y + 0.5) * T); if (!hz) ctx.rotate(Math.PI / 2);
  ctx.strokeStyle = '#2a1a0a'; ctx.lineWidth = 2;
  const d = s.survivor.drop, mine = d && Math.floor(d.x) === x && Math.floor(d.y) === y && !reduced;
  const dk = mine ? Math.min(1, 2 * (s.now - d.start) / (d.until - d.start)) : c === 'D' ? 1 : 0; // fall progress; lands at half-time; reduced: switches with the tile
  if (dk < 1) drawBoard(ctx, T, dk); // upright board, tipping over about its wall end as dk grows
  const br = s.hunter.breaking, own = br && Math.floor(br.x) === x && Math.floor(br.y) === y && breakPhase(br, s.now);
  if (own && !reduced) ctx.translate(Math.sin(s.now * 70) * 0.04 * T * (1 - own.f) ** 3, 0); // planks jolt on each strike
  if (dk >= 1) { // dropped: one 0.9 x 1.0 rectangle of boards running along x
    ctx.fillStyle = '#6b4a2a'; for (let i = 0; i < 5; i++) { ctx.fillRect(-0.45 * T, (-0.5 + i * 0.2) * T, 0.9 * T, 0.2 * T); ctx.strokeRect(-0.45 * T, (-0.5 + i * 0.2) * T, 0.9 * T, 0.2 * T); }
    ctx.fillStyle = '#d03030'; ctx.fillRect(-0.03 * T, -0.46 * T, 0.06 * T, 0.92 * T); // dropped marker: hunter must break it
    if (own) { ctx.strokeStyle = '#120a04'; ctx.lineWidth = 2; for (let i = 0; i <= own.n; i++) { const y0 = (-0.4 + i * 0.27) * T; ctx.beginPath(); ctx.moveTo(-0.45 * T, y0); ctx.lineTo(-0.2 * T, y0 + 0.06 * T); ctx.lineTo(0.12 * T, y0 - 0.04 * T); ctx.lineTo(0.45 * T, y0 + 0.05 * T); ctx.stroke(); } } // a crack per strike
  }
  if (mine && dk >= 1) drawDust(ctx, T, (s.now - d.start - (d.until - d.start) / 2) / ((d.until - d.start) / 2));
  ctx.restore(); ctx.lineWidth = 1; ctx.globalAlpha = 1;
}

// climbing in or out: the door swings open and shut (a run-in snaps it) while the body moves between the door spot and inside
function lockerAnim(s) {
  const k = s.survivor.locker, l = k && k.phase !== 'in' && s.map.lockers.find((q) => q.id === k.id);
  if (!l || !(k.until > k.start)) return null;
  const u = Math.max(0, Math.min(1, (s.now - k.start) / (k.until - k.start))), sv = s.survivor;
  const w = Math.max(0, Math.min(1, (u - 0.2) / 0.6)), t = k.phase === 'enter' ? w : 1 - w, e = t * t * (3 - 2 * t);
  const { x: ix, y: iy } = lockerGeom(s.map, l);
  return { l, door: Math.min(1, (k.fast ? 3 : 1.6) * Math.sin(Math.PI * u)), x: sv.x + (ix - sv.x) * e, y: sv.y + (iy - sv.y) * e, e,
    dir: k.phase === 'enter' ? { x: -l.face.x, y: -l.face.y } : { ...l.face } };
}

// locker: a LOCKER_W x LOCKER_D steel cabinet, back to the wall band; local +y = the door side (`face`), so the corner one turns 45°; the hunter opening it swings the door out
export function drawLocker(ctx, s, l, T) {
  const o = s.hunter.opening;
  let open = o?.lockerId === l.id && o.until !== null ? Math.max(0, Math.min(1, 1 - (o.until - s.now) / CONFIG.LOCKER_SEARCH_TIME)) : 0;
  const w = CONFIG.LOCKER_W / 2, d = CONFIG.LOCKER_D / 2, g = lockerGeom(s.map, l), an = lockerAnim(s);
  if (an?.l === l) open = Math.max(open, an.door);
  if (g.tri) { ctx.fillStyle = '#4a5260'; ctx.beginPath(); g.tri.forEach(([px, py]) => ctx.lineTo(px * T, py * T)); ctx.fill(); } // corner cabinet: its back fills the corner
  ctx.save(); ctx.translate(g.x * T, g.y * T); ctx.rotate(g.ang);
  ctx.fillStyle = '#4a5260'; ctx.fillRect(-w * T, -d * T, 2 * w * T, 2 * d * T);
  ctx.strokeStyle = '#1a1d24'; ctx.lineWidth = 2; ctx.strokeRect(-w * T, -d * T, 2 * w * T, 2 * d * T);
  ctx.fillStyle = '#2a2f38'; for (let i = 0; i < 3; i++) ctx.fillRect(-0.3 * w * 2 * T, (-0.6 + i * 0.45) * d * T, 0.6 * w * 2 * T, 0.12 * d * T); // vents on the roof
  if (open) { ctx.fillStyle = '#07090c'; ctx.fillRect((-w + 0.04) * T, (d - 0.15) * T, (2 * w - 0.08) * T, 0.15 * T); } // dark inside
  else if (s.survivor.locker?.id === l.id && s.survivor.locker.phase === 'in') { ctx.fillStyle = '#000'; ctx.fillRect(-0.26 * T, (d - 0.08) * T, 0.52 * T, 0.04 * T); } // someone holds the door ajar: a slit of shadow
  const a = open * 1.2; // the door: a line along the front edge, hinged at its left end
  ctx.strokeStyle = '#a8b0bd'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-w * T, d * T); ctx.lineTo((-w + 2 * w * Math.cos(a)) * T, (d + 2 * w * Math.sin(a)) * T); ctx.stroke();
  ctx.restore(); ctx.lineWidth = 1;
}

// window in the 0.4 band; local frame: y runs along the wall line
export function drawWindow(ctx, s, x, y, T) {
  const m = s.map;
  const locked = isLockedForSurvivor(s.windows, `${x},${y}`, s.now), hz = isHoriz(m, x, y);
  ctx.save(); ctx.translate((x + 0.5) * T, (y + 0.5) * T); if (!hz) ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#07090c'; ctx.fillRect(-0.2 * T, -0.5 * T, 0.4 * T, T); // open gap in the plank wall, no glass
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(-0.08 * T, -0.4 * T, 0.24 * T, 0.8 * T); // beam's shadow
  ctx.fillStyle = '#8a6232'; ctx.fillRect(-0.13 * T, -0.4 * T, 0.26 * T, 0.8 * T); // waist-high sill beam along the wall line
  ctx.fillStyle = '#b48a52'; ctx.fillRect(-0.13 * T, -0.4 * T, 0.13 * T, 0.8 * T); // lit top face
  ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 1; ctx.beginPath(); for (const gx of [-0.07, 0.05]) { ctx.moveTo(gx * T, -0.38 * T); ctx.lineTo(gx * T, 0.38 * T); } ctx.stroke(); // grain
  ctx.lineWidth = 2; ctx.strokeRect(-0.13 * T, -0.4 * T, 0.26 * T, 0.8 * T); // dark edge
  ctx.fillStyle = '#5a3d22'; for (const py of [-0.5, 0.38]) { ctx.fillRect(-0.2 * T, py * T, 0.4 * T, 0.12 * T); ctx.strokeRect(-0.2 * T, py * T, 0.4 * T, 0.12 * T); } // posts at the wall ends
  if (locked) { // boarded up: two planks and a red X
    ctx.fillStyle = '#a07a48'; ctx.fillRect(-0.2 * T, -0.28 * T, 0.4 * T, 0.14 * T); ctx.fillRect(-0.2 * T, 0.14 * T, 0.4 * T, 0.14 * T);
    ctx.strokeStyle = '#d03030'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-0.15 * T, -0.3 * T); ctx.lineTo(0.15 * T, 0.3 * T); ctx.moveTo(0.15 * T, -0.3 * T); ctx.lineTo(-0.15 * T, 0.3 * T); ctx.stroke();
  }
  ctx.restore(); ctx.lineWidth = 1;
}

export function render(ctx, s, view = {}) {
  const { canvas } = ctx, m = s.map, T = CONFIG.TILE_PX;
  const cam = camera(s.survivor, m, canvas.width / T, canvas.height / T);
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.save(); ctx.translate(-cam.x * T, -cam.y * T);
  const fill = (c, x, y, w = 1, h = 1) => { ctx.fillStyle = c; ctx.fillRect(x * T, y * T, w * T, h * T); };
  const dot = (c, x, y, r) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x * T, y * T, r * T, 0, 7); ctx.fill(); };

  const seeChests = s.perks.has('treasure') || view.bare;
  const closedChest = (x, y) => { fill('#8a5a2a', x + 0.18, y + 0.35, 0.64, 0.42); fill('#b9873a', x + 0.18, y + 0.35, 0.64, 0.14); fill(PALETTE.amber, x + 0.44, y + 0.42, 0.12, 0.14); };
  m.tiles.forEach((row, y) => row.forEach((c, x) => {
    if (x + 1 < cam.x || y + 1 < cam.y || x > cam.x + canvas.width / T || y > cam.y + canvas.height / T) return;
    if (c === ' ') return; // outside the arena: the background
    fill(PALETTE.floor, x, y); fill(PALETTE.grid, x, y, 1, 0.025); fill(PALETTE.grid, x, y, 0.025, 1);
    if (c === '#') { // same rects as collision; highlight/shadow strips only on the centre square's free sides
      const [r0, ...arms] = solidRects(m, x, y), [x0, y0, x1, y1] = r0;
      for (const [a, b, c2, d] of [r0, ...arms]) fill(PALETTE.wall, a, b, c2 - a, d - b);
      if (!arms.some((r) => r[1] < y0)) fill(PALETTE.wallTop, x0, y0, x1 - x0, 0.06);
      if (!arms.some((r) => r[3] > y1)) fill('rgba(0,0,0,0.25)', x0, y1 - 0.06, x1 - x0, 0.06);
    } else if (c === 'e') for (const [a, b, c2, d] of solidRects(m, x, y)) fill(PALETTE.wall, a, b, c2 - a, d - b); // a short wall end
    else if (c === 'G' || c === 'X') fill(PALETTE.wall, x, y);
    if (c === 'C') {
      const o = s.chests.find((q) => Math.floor(q.x) === x && Math.floor(q.y) === y)?.opened;
      if (o) { fill('#3a2a16', x + 0.18, y + 0.35, 0.64, 0.42); fill('#1a120a', x + 0.26, y + 0.42, 0.48, 0.2); fill('#b9873a', x + 0.18, y + 0.14, 0.64, 0.12); } // lid up, empty inside
      else if (seeChests) closedChest(x, y); // without Шукач скарбів: drawn later, only inside his sight
    }
    if (c === '=') { fill('rgba(107,214,138,0.25)', x, y); fill(PALETTE.good, x, y, 1, 0.08); } // past this line he is out
    if (c === 'P' || c === 'D') drawPallet(ctx, s, x, y, T, !!view.reducedMotion);
    if (c === 'W') drawWindow(ctx, s, x, y, T);
  }));
  for (const l of m.lockers) drawLocker(ctx, s, l, T); // after all tiles: its back reaches into the wall tiles, the corner one into a later one
  for (const e of s.gates ?? []) { // the leaves part from the middle over GATE_SLIDE_TIME; closed: red bars, powered: amber
    const xs = e.tiles.map(([x]) => x), ys = e.tiles.map(([, y]) => y), x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs) + 1, y1 = Math.max(...ys) + 1;
    const along = x1 - x0 >= y1 - y0, len = along ? x1 - x0 : y1 - y0, half = len / 2;
    const k = e.open ? 1 : e.slideStart != null ? Math.min(1, (s.now - e.slideStart) / CONFIG.GATE_SLIDE_TIME) : 0, leaf = half * (1 - k);
    fill('#14301c', x0, y0, x1 - x0, y1 - y0);
    ctx.strokeStyle = e.slideStart != null ? '#7a5a3a' : s.powered ? PALETTE.amber : '#a03030'; ctx.lineWidth = 3;
    for (const from of [0, len - leaf]) { // two leaves, each pushed back into its end of the opening
      if (leaf <= 0.01) break;
      if (along) fill('#2a1214', x0 + from, y0, leaf, 1); else fill('#2a1214', x0, y0 + from, 1, leaf);
      for (let t = from + 0.15; t < from + leaf; t += 0.25) { ctx.beginPath(); if (along) { ctx.moveTo((x0 + t) * T, (y0 + 0.05) * T); ctx.lineTo((x0 + t) * T, (y1 - 0.05) * T); } else { ctx.moveTo((x0 + 0.05) * T, (y0 + t) * T); ctx.lineTo((x1 - 0.05) * T, (y0 + t) * T); } ctx.stroke(); }
    }
    ctx.lineWidth = 1;
    const v = e.lever;
    if (!v) continue;
    const p = e.slideStart != null ? 1 : e.progress / CONFIG.GATE_OPEN_TIME, d = e.y > v.y ? 1 : -1, fy = (a, h) => d > 0 ? v.y + a : v.y - a - h; // d: toward the gate's wall (down or up)
    fill('#3a3f4c', v.x - 0.32, fy(-0.1, 0.55), 0.64, 0.55); fill('#22252e', v.x - 0.06, fy(-0.4, 0.35), 0.12, 0.35); // the box on the wall and its handle
    for (let i = 0; i < 3; i++) dot(p >= (i + 1) / 3 - 1e-6 ? '#ff3030' : s.powered ? '#5a1c1c' : '#2a1010', v.x - 0.2 + i * 0.2, v.y + d * 0.1, 0.07); // DBD: a red light at 1/3, 2/3 and full
    if (e.progress > 0 && e.slideStart == null) fill(PALETTE.good, v.x - 0.3, fy(0.3, 0.08), 0.6 * Math.min(1, p), 0.08);
  }

  const reduced = !!view.reducedMotion;
  for (const g of s.gens) {
    const cx = g.x * T, cy = g.y * T;
    if (g.fixed) { ctx.fillStyle = 'rgba(107,214,138,0.18)'; ctx.beginPath(); ctx.arc(cx, cy, 0.75 * T, 0, 7); ctx.fill(); }
    else if (g.regressing) { ctx.fillStyle = `rgba(255,40,30,${reduced ? 0.2 : 0.15 + 0.15 * Math.sin(s.now * 8)})`; ctx.beginPath(); ctx.arc(cx, cy, 0.8 * T, 0, 7); ctx.fill(); }
    fill('#262b39', g.x - 0.4, g.y - 0.45, 0.8, 0.9); // server rack
    ctx.strokeStyle = g.fixed ? PALETTE.good : PALETTE.wallTop; ctx.lineWidth = 2; ctx.strokeRect((g.x - 0.4) * T, (g.y - 0.45) * T, 0.8 * T, 0.9 * T); ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) fill('#14171f', g.x - 0.3, g.y - 0.05 + i * 0.15, 0.6, 0.08); // vents
    for (let i = 0; i < CONFIG.GEN_STAGES; i++) dot(i < g.stage ? (g.regressing ? '#ff3030' : PALETTE.good) : (g.regressing ? '#661818' : '#4a5060'), g.x - 0.25 + i * 0.25, g.y - 0.3, 0.07); // stage lamps
    if (g.fixed) { ctx.fillStyle = PALETTE.good; ctx.font = `bold ${T * 0.3}px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('OK', cx, cy + T * 0.42); }
    else dot(PALETTE.amber, g.x, g.y + 0.35, 0.06);
    for (let i = 0; i < g.breaks; i++) dot('#ff6b6b', g.x - 0.3 + i * 0.3, g.y - 0.6, 0.08); // bug marks
  }

  const sv = s.survivor, h = s.hunter, V = CONFIG.VISION_RADIUS;
  const polys = peekPolygons(m, sv, V, CONFIG.VISION_RAYS);
  const trace = (pts) => { ctx.moveTo(pts[0].x * T, pts[0].y * T); for (const p of pts) ctx.lineTo(p.x * T, p.y * T); ctx.closePath(); };
  ctx.fillStyle = PALETTE.shadow;
  if (!view.bare) { // bare (tutorial): no darkness or vision fog
  ctx.save(); // shadow = outside every polygon: clip to each complement in turn (clips intersect)
  for (const poly of polys) { ctx.beginPath(); ctx.rect(cam.x * T, cam.y * T, canvas.width, canvas.height); trace(poly); ctx.clip('evenodd'); }
  ctx.fillRect(cam.x * T, cam.y * T, canvas.width, canvas.height);
  ctx.restore();
  }
  ctx.save();
  ctx.beginPath(); if (view.bare) ctx.rect(cam.x * T, cam.y * T, canvas.width, canvas.height); else for (const poly of polys) trace(poly); ctx.clip(); // nonzero: union (all polys wind the same way)
  if (!seeChests) for (const c of s.chests) if (!c.opened) closedChest(Math.floor(c.x), Math.floor(c.y));
  const hz = s.hatch; // seen only in sight: open, a dark hole with a green glow; shut, a cross-barred lid
  if (hz?.open) { dot('rgba(107,214,138,0.25)', hz.x, hz.y, 0.5); dot('#06080a', hz.x, hz.y, 0.35); ctx.strokeStyle = PALETTE.good; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(hz.x * T, hz.y * T, 0.35 * T, 0, 7); ctx.stroke(); ctx.lineWidth = 1; }
  else if (hz?.closed) { dot('#3a3f4c', hz.x, hz.y, 0.38); ctx.strokeStyle = '#14171f'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo((hz.x - 0.25) * T, (hz.y - 0.25) * T); ctx.lineTo((hz.x + 0.25) * T, (hz.y + 0.25) * T); ctx.moveTo((hz.x + 0.25) * T, (hz.y - 0.25) * T); ctx.lineTo((hz.x - 0.25) * T, (hz.y + 0.25) * T); ctx.stroke(); ctx.lineWidth = 1; }
  if (!view.bare) {
    const vg = ctx.createRadialGradient(sv.x * T, sv.y * T, V * T * 0.5, sv.x * T, sv.y * T, V * T);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.5)');
    ctx.fillStyle = vg; ctx.fillRect(cam.x * T, cam.y * T, canvas.width, canvas.height);
  }
  for (const b of s.blood ?? []) {
    const k = 1 - (s.now - b.t) / CONFIG.BLOOD_FADE;
    ctx.fillStyle = `rgba(${Math.round(60 + 80 * k)},0,0,${k})`;
    ctx.beginPath(); ctx.arc(b.x * T, b.y * T, 0.12 * T, 0, 7); ctx.fill();
  }
  if (s.perks.has('pathfinder') || view.debug) {
    ctx.lineWidth = 0.03 * T;
    for (const m of s.scratches ?? []) {
      ctx.globalAlpha = 1 - (1 - CONFIG.SCRATCH_FADE_MIN) * Math.min(1, (s.now - m.t) / m.life);
      for (let c = 0; c < 3; c++) {
        ctx.strokeStyle = PALETTE.scratch[c]; ctx.shadowColor = PALETTE.scratch[2]; ctx.shadowBlur = c === 2 ? 6 : 0;
        ctx.beginPath();
        for (const l of m.lines) if (l.c === c) { ctx.moveTo(l.x0 * T, l.y0 * T); ctx.lineTo(l.x1 * T, l.y1 * T); }
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1; ctx.shadowBlur = 0; ctx.lineWidth = 1;
  }
  for (const g of s.ground) drawItem(ctx, g.item.kind, g.x, g.y, T);
  if (sv.flashOn) {
    const burst = s.now < (sv.flashBurstUntil ?? -1), d = sv.aim ?? sv.dir; // burst: the wide flash that blinds
    const half = ((burst ? 2 * CONFIG.FLASH_HALF_ANGLE_DEG : flashHalf(s)) * Math.PI) / 180, R = CONFIG.FLASH_RANGE, a = Math.atan2(d.y, d.x);
    const fg = ctx.createRadialGradient(sv.x * T, sv.y * T, 0, sv.x * T, sv.y * T, R * T);
    fg.addColorStop(0, burst ? 'rgba(255,255,235,0.95)' : 'rgba(255,240,170,0.6)'); fg.addColorStop(1, 'rgba(255,240,170,0)');
    ctx.fillStyle = fg; ctx.beginPath(); trace([sv, ...visibilityPolygon(m, sv, R, 24, a - half, 2 * half)]); ctx.fill();
  }
  for (const n of view.debug ? s.noises : []) { // the survivor does not see noise; only ?debug draws it
    const age = s.now - n.t;
    if (n.radius === Infinity || n.radius === CONFIG.RUN_NOISE_RADIUS || age > 2) continue; // no footstep rings even in ?debug (author: the survivor must not see them)
    ctx.strokeStyle = `rgba(255,255,255,${1 - age / 2})`;
    ctx.beginPath(); ctx.arc(n.x * T, n.y * T, Math.min(n.radius, 1 + age * 4) * T, 0, 7); ctx.stroke();
  }

  if (hunterPresent(s)) {
  const sp = (CONFIG.HUNTER_LIGHT_SPREAD_DEG * Math.PI) / 180, L = CONFIG.LUNGE_RANGE * CONFIG.HUNTER_LIGHT_MULT;
  const cone = [h, ...visibilityPolygon(m, h, L, 24, Math.atan2(h.face.y, h.face.x) - sp / 2, sp)];
  const lg = ctx.createRadialGradient(h.x * T, h.y * T, 0, h.x * T, h.y * T, L * T);
  lg.addColorStop(0, PALETTE.light + '0.55)'); lg.addColorStop(1, PALETTE.light + '0)');
  ctx.fillStyle = lg; ctx.beginPath(); trace(cone); ctx.fill();
  ctx.save(); ctx.beginPath(); trace(visibilityPolygon(m, h, 2, 48)); ctx.clip(); // his sprite (the cleaver) stops at the walls round him (author: seen through walls)
  drawHunter(ctx, s, reduced, T);
  ctx.restore();
  if (view.debug) { // his plan: the way he walks, his trick, whether he sees (👁) or hears (👂) you, a double-back cooldown (⏳)
    const hh = s.hunter, p = hh.path ?? [];
    if (p.length) { ctx.strokeStyle = 'rgba(255,255,0,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(hh.x * T, hh.y * T); for (const q of p) ctx.lineTo(q.x * T, q.y * T); ctx.stroke(); }
    const tag = [hh.state, hh.trick && `${hh.trick.kind}${hh.trick.follow === false ? '↺' : ''}`, hh.wg && (hh.wg.fake ? '50/50:фейк' : hh.wg.to ? '50/50:перехоп' : '50/50:раш'), hh.press && !hh.press.done && 'тисне', s.now - (hh.lastSeenAt ?? -9) < 0.1 && '👁/👂', s.now < (hh.doubleBackUntil ?? -1) && '⏳'].filter(Boolean).join(' ');
    ctx.fillStyle = '#fff'; ctx.font = `12px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText(tag, hh.x * T, (hh.y - 0.5) * T);
  }
  }

  ctx.restore();
  if (s.mark) { ctx.strokeStyle = PALETTE.amber; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(s.mark.x * T, s.mark.y * T, 0.7 * T, 0, 7); ctx.stroke(); ctx.lineWidth = 1; } // tutorial: the object of the step, through the shadow
  if (s.mark && Math.hypot(s.mark.x - sv.x, s.mark.y - sv.y) > 1.5) { // tutorial: an arrow by the survivor points at it
    ctx.save(); ctx.translate(sv.x * T, sv.y * T); ctx.rotate(Math.atan2(s.mark.y - sv.y, s.mark.x - sv.x));
    ctx.fillStyle = PALETTE.amber; ctx.strokeStyle = '#000'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(1.15 * T, 0); ctx.lineTo(0.75 * T, -0.25 * T); ctx.lineTo(0.75 * T, 0.25 * T); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore(); ctx.lineWidth = 1;
  }
  if (s.perks.has('treasure')) for (const c of s.chests) if (!c.opened) { ctx.fillStyle = PALETTE.amber; ctx.beginPath(); ctx.arc(c.x * T, c.y * T, 0.3 * T, 0, 7); ctx.fill(); } // seen through the shadow
  if (s.now < sv.hasteUntil) { ctx.globalAlpha = 0.4; dot('#ffd27a', sv.x - 0.4, sv.y, 0.3); dot('#ffd27a', sv.x - 0.8, sv.y, 0.25); ctx.globalAlpha = 1; }
  const an = !reduced && lockerAnim(s);
  if (an) { ctx.globalAlpha = 1 - 0.75 * an.e; drawSurvivor(ctx, { ...s, survivor: { ...sv, x: an.x, y: an.y, dir: an.dir, vx: 0, vy: 0 } }, reduced, T); ctx.globalAlpha = 1; } // fades as the cabinet swallows him
  else if (sv.locker?.phase !== 'in') drawSurvivor(ctx, s, reduced, T); // hidden in a locker
  ctx.restore();

  const hitAge = s.now - sv.lastHitAt;
  if (!view.bare && hitAge >= 0 && hitAge < HIT_FLASH) {
    if (reduced) { ctx.strokeStyle = '#d03030'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10); ctx.lineWidth = 1; }
    else { ctx.fillStyle = `rgba(200,0,0,${0.45 * (1 - hitAge / HIT_FLASH)})`; ctx.fillRect(0, 0, canvas.width, canvas.height); }
  }
  const d = Math.hypot(s.hunter.x - sv.x, s.hunter.y - sv.y);
  if (!view.bare && hunterPresent(s) && d < CONFIG.TERROR_RADIUS) {
    const a = 0.6 * (1 - d / CONFIG.TERROR_RADIUS), W = canvas.width, H = canvas.height;
    const px = (sv.x - cam.x) * T, py = (sv.y - cam.y) * T;
    const g = ctx.createRadialGradient(px, py, H * 0.35, px, py, W * 0.6);
    g.addColorStop(0, 'rgba(200,0,0,0)'); g.addColorStop(1, `rgba(200,0,0,${a})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }

  const lev = sv.lever && s.gates.find((g) => g.id === sv.lever), jmp = sv.jump;
  if (sv.action || lev || jmp) {
    const k = lev ? lev.progress / CONFIG.GATE_OPEN_TIME : jmp ? (s.now - jmp.start) / CONFIG.HATCH_JUMP_TIME : (s.now - sv.action.start) / sv.action.time;
    const px = (sv.x - cam.x) * T, py = (sv.y - cam.y - 0.8) * T;
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.beginPath(); ctx.arc(px, py, 10, 0, 7); ctx.stroke();
    ctx.strokeStyle = '#6bd68a'; ctx.beginPath(); ctx.arc(px, py, 10, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * Math.min(1, k)); ctx.stroke(); ctx.lineWidth = 1;
  }
  if (!view.bare) {
  ctx.fillStyle = 'rgba(10,12,18,0.72)'; ctx.fillRect(0, 0, 440, 84);
  ctx.fillStyle = PALETTE.amber; ctx.fillRect(0, 0, 3, 84);
  ctx.fillStyle = PALETTE.bone; ctx.font = `16px ${FONT}`; ctx.textAlign = 'left';
  const it = sv.item;
  const line = `Предмет: ${it ? ITEM_HUD[it.kind](it) : '—'}`, r = it ? rar(it) : '', k = r ? line.indexOf(r) : -1;
  if (k < 0) ctx.fillText(line, 12, 48);
  else { // the rarity word in its colour
    const a = line.slice(0, k), wa = ctx.measureText(a).width, wr = ctx.measureText(r).width;
    ctx.fillText(a, 12, 48);
    ctx.fillStyle = RARITY_COLOR[it.rarity ?? 0] ?? PALETTE.bone; ctx.fillText(r, 12 + wa, 48);
    ctx.fillStyle = PALETTE.bone; ctx.fillText(line.slice(k + r.length), 12 + wa + wr, 48);
  }
  ctx.textAlign = 'center';
  hints(s).reverse().forEach((line, i) => { // stacked bottom-centre, clear of the top-centre badges
    const w = ctx.measureText(line).width + 20, y = canvas.height - 24 - i * 30;
    ctx.fillStyle = 'rgba(10,12,18,0.72)'; ctx.fillRect(canvas.width / 2 - w / 2, y - 20, w, 26);
    ctx.fillStyle = PALETTE.bone; ctx.fillText(line, canvas.width / 2, y);
  });
  ctx.textAlign = 'left';
  ctx.font = `bold 18px ${FONT}`;
  if (s.spineChill) { ctx.fillStyle = '#ff6b6b'; ctx.fillText('Мороз по шкірі: він дивиться на тебе', 220, 24); ctx.fillStyle = PALETTE.bone; }
  ctx.fillText(`Генератори: ${s.gens.filter((g) => g.fixed).length}/${CONFIG.GENS_REQUIRED}`, 12, 24);
  if (s.powered) { ctx.fillStyle = PALETTE.amber; ctx.fillText('Ворота живлені', 220, 48); }
  if (s.collapseUntil !== null && s.collapseUntil !== undefined) { ctx.fillStyle = '#ff6b6b'; ctx.fillText(`Колапс: ${Math.max(0, Math.ceil(s.collapseUntil - s.now))} с`, 220, 72); }
  ctx.fillStyle = PALETTE.bone;
  }
  if (s.hatch?.openedAt !== undefined && s.now - s.hatch.openedAt < CONFIG.TEAM_SHOW_TIME) { ctx.fillStyle = PALETTE.good; ctx.font = `bold 18px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('Відкрився люк', canvas.width / 2, 150); }
  drawExhaustion(ctx, s, canvas.width);
  if (!view.bare) drawPerks(ctx, s, canvas.width, canvas.height);
  if (s.now - s.teamAt < CONFIG.TEAM_SHOW_TIME) { ctx.fillStyle = PALETTE.bone; ctx.font = `bold 18px ${FONT}`; ctx.textAlign = "center"; ctx.fillText("Хтось полагодив етап генератора", canvas.width / 2, 120); }
}
