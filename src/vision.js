import { solidRects, moveWithCollision } from './map.js';
import { CONFIG } from './config.js';

// first entry t >= 0 of the ray (from, d) into a rect (slab method); 0 if it starts inside; Infinity if missed
function rayRect(from, dx, dy, [x0, y0, x1, y1]) {
  let lo = 0, hi = Infinity;
  for (const [p, d, a, b] of [[from.x, dx, x0, x1], [from.y, dy, y0, y1]]) {
    if (d === 0) { if (p < a || p > b) return Infinity; continue; }
    const t1 = (a - p) / d, t2 = (b - p) / d;
    lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2));
  }
  return lo <= hi ? lo : Infinity;
}

// Rays at a0 + span*i/rays (i = 0..rays); each ends at the first sight-blocking rect or at `radius` (DDA over cells, rect test per cell).
export function visibilityPolygon(map, from, radius, rays, a0 = 0, span = 2 * Math.PI) {
  const pts = [];
  for (let i = 0; i <= rays; i++) {
    const a = a0 + (span * i) / rays, dx = Math.cos(a), dy = Math.sin(a);
    let tx = Math.floor(from.x), ty = Math.floor(from.y), t = 0;
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    let nx = dx === 0 ? Infinity : ((dx > 0 ? tx + 1 : tx) - from.x) / dx;
    let ny = dy === 0 ? Infinity : ((dy > 0 ? ty + 1 : ty) - from.y) / dy;
    const ddx = dx === 0 ? Infinity : Math.abs(1 / dx), ddy = dy === 0 ? Infinity : Math.abs(1 / dy);
    const hitIn = (cx, cy) => Math.min(...solidRects(map, cx, cy, true).map((r) => rayRect(from, dx, dy, r)));
    let hit = hitIn(tx, ty); // 0 when started inside a wall: polygon collapses to the origin
    if (hit < radius) { pts.push({ x: from.x + dx * hit, y: from.y + dy * hit }); continue; }
    for (;;) {
      const nt = Math.min(nx, ny);
      if (nt >= radius) { t = radius; break; }
      if (nx < ny) { tx += sx; nx += ddx; } else { ty += sy; ny += ddy; }
      t = nt;
      hit = hitIn(tx, ty);
      if (hit < radius) { t = hit; break; }
    }
    pts.push({ x: from.x + dx * t, y: from.y + dy * t });
  }
  return pts;
}

// Union of visibility polygons from the centre and 4 eye points pushed out up to VISION_PEEK (stopping at walls), like DBD's peeking camera.
// shortcut: peek polygons use half the rays, raise if edges look jagged.
export function peekPolygons(map, from, radius, rays) {
  const out = [visibilityPolygon(map, from, radius, rays)];
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    let p = from;
    for (let i = 0; i < 7; i++) { // small steps so a thin wall is never jumped
      const q = moveWithCollision(map, p, dx * CONFIG.VISION_PEEK / 7, dy * CONFIG.VISION_PEEK / 7, 0.05);
      if (q.x === p.x && q.y === p.y) break;
      p = q;
    }
    out.push(visibilityPolygon(map, p, radius, rays >> 1));
  }
  return out;
}
