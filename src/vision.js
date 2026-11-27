import { isSolid } from './map.js';

// Rays at a0 + span*i/rays (i = 0..rays); each ends at the first solid cell face or at `radius` (DDA over cells).
export function visibilityPolygon(map, from, radius, rays, a0 = 0, span = 2 * Math.PI) {
  const pts = [];
  for (let i = 0; i <= rays; i++) {
    const a = a0 + (span * i) / rays, dx = Math.cos(a), dy = Math.sin(a);
    let tx = Math.floor(from.x), ty = Math.floor(from.y), t = 0;
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1;
    let nx = dx === 0 ? Infinity : ((dx > 0 ? tx + 1 : tx) - from.x) / dx;
    let ny = dy === 0 ? Infinity : ((dy > 0 ? ty + 1 : ty) - from.y) / dy;
    const ddx = dx === 0 ? Infinity : Math.abs(1 / dx), ddy = dy === 0 ? Infinity : Math.abs(1 / dy);
    if (isSolid(map, tx, ty)) nx = ny = 0; // started inside a wall: polygon collapses to the origin
    for (;;) {
      const nt = Math.min(nx, ny);
      if (nt >= radius) { t = radius; break; }
      if (nx < ny) { tx += sx; nx += ddx; } else { ty += sy; ny += ddy; }
      t = nt;
      if (isSolid(map, tx, ty)) break;
    }
    pts.push({ x: from.x + dx * t, y: from.y + dy * t });
  }
  return pts;
}
