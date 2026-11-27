import { CONFIG } from './config.js';

// Running lays a mark every SCRATCH_STEP tiles; lines are rolled here so render only draws.
export function updateScratches(s, dt) {
  const sv = s.survivor, speed = Math.hypot(sv.vx, sv.vy);
  s.scratches = s.scratches.filter((m) => m.until > s.now);
  if (!sv.running || speed <= 0.1) return;
  s.scratchAcc += speed * dt;
  while (s.scratchAcc >= CONFIG.SCRATCH_STEP) {
    s.scratchAcc -= CONFIG.SCRATCH_STEP;
    const life = CONFIG.SCRATCH_LIFE - (s.perks.has('lightFoot') ? CONFIG.SCRATCH_LIGHT_FOOT : 0);
    const lines = [], { x: dx, y: dy } = sv.dir;
    for (let i = 0; i < CONFIG.SCRATCH_LINES; i++) {
      const p = (s.rng() - 0.5) * CONFIG.SCRATCH_WIDTH, a = (s.rng() - 0.5) * CONFIG.SCRATCH_STEP;
      const cx = sv.x - dy * p + dx * a, cy = sv.y + dx * p + dy * a;
      const ang = s.rng() * Math.PI, len = 0.12 + s.rng() * 0.18;
      const hx = Math.cos(ang) * len / 2, hy = Math.sin(ang) * len / 2;
      lines.push({ x0: cx - hx, y0: cy - hy, x1: cx + hx, y1: cy + hy, c: Math.floor(s.rng() * 3) });
    }
    s.scratches.push({ x: sv.x, y: sv.y, t: s.now, until: s.now + life, life, lines });
  }
}
