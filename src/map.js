const solidCh = (c) => c === '#' || c === 'G';

export function parseMap(rows) {
  const map = { w: rows[0].length, h: rows.length, tiles: rows.map((r) => [...r]),
    gens: [], windows: [], pallets: [], chests: [], exit: null, survivorSpawn: null, hunterSpawn: null };
  map.tiles.forEach((row, y) => row.forEach((c, x) => {
    const p = { x: x + 0.5, y: y + 0.5 };
    if (c === 'G') map.gens.push({ id: `g${map.gens.length}`, ...p });
    else if (c === 'C') map.chests.push({ id: `c${map.chests.length}`, ...p });
    else if (c === 'W') map.windows.push({ key: `${x},${y}`, ...p });
    else if (c === 'P') map.pallets.push({ key: `${x},${y}`, ...p });
    else if (c === 'E') map.exit = p;
    else if (c === 'S') map.survivorSpawn = p;
    else if (c === 'H') map.hunterSpawn = p;
  }));
  return map;
}

const tileAt = (map, tx, ty) => map.tiles[ty]?.[tx];

export const isSolid = (map, tx, ty) => {
  const c = tileAt(map, tx, ty);
  return c === undefined || solidCh(c);
};

// shortcut: samples every 0.05 tile, can clip a corner exactly; upgrade to DDA if it matters.
export function hasLineOfSight(map, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05);
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    if (isSolid(map, Math.floor(a.x + (b.x - a.x) * t), Math.floor(a.y + (b.y - a.y) * t))) return false;
  }
  return true;
}

export function findPath(map, from, to, isBlocked = () => false) {
  const key = (x, y) => y * map.w + x;
  const sx = Math.floor(from.x), sy = Math.floor(from.y);
  const tx = Math.floor(to.x), ty = Math.floor(to.y);
  const prev = new Map([[key(sx, sy), null]]);
  const queue = [[sx, sy]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    if (x === tx && y === ty) {
      const path = [];
      for (let k = key(x, y); prev.get(k) !== null; k = prev.get(k)) path.unshift({ x: (k % map.w) + 0.5, y: Math.floor(k / map.w) + 0.5 });
      return path;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (isSolid(map, nx, ny) || isBlocked(nx, ny) || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  return null;
}

// 'P' = standing pallet (floor), 'D' = dropped pallet (blocks bodies, not sight; BFS still passes so the hunter plans to break it)
const solidForMove = (map, tx, ty) => isSolid(map, tx, ty) || 'WD'.includes(tileAt(map, tx, ty));

// nearest tile of kind `ch` whose centre is within `reach` of p (3x3 scan), or null
export function tileNear(map, p, ch, reach) {
  let best = null;
  for (let ty = Math.floor(p.y) - 1; ty <= Math.floor(p.y) + 1; ty++)
    for (let tx = Math.floor(p.x) - 1; tx <= Math.floor(p.x) + 1; tx++) {
      const d = Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y);
      if (tileAt(map, tx, ty) === ch && d <= reach && (!best || d < best.d)) best = { x: tx + 0.5, y: ty + 0.5, d };
    }
  return best;
}

// true when a window/pallet tile is crossed along x (floor left and right)
export const isHoriz = (map, tx, ty) => [-1, 1].every((d) => !isSolid(map, tx + d, ty) && !'WD'.includes(tileAt(map, tx + d, ty)));

function hits(map, x, y, r) {
  for (let ty = Math.floor(y - r); ty <= Math.floor(y + r); ty++)
    for (let tx = Math.floor(x - r); tx <= Math.floor(x + r); tx++) {
      if (!solidForMove(map, tx, ty)) continue;
      const cx = Math.max(tx, Math.min(x, tx + 1)), cy = Math.max(ty, Math.min(y, ty + 1));
      if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return true;
    }
  return false;
}

// a blocked step is halved until it fits, so fast moves (lunge) still reach the wall
export function moveWithCollision(map, pos, dx, dy, radius) {
  let { x, y } = pos;
  for (let k = 0; k < 6 && dx && hits(map, x + dx, y, radius); k++) dx = k < 5 ? dx / 2 : 0;
  x += dx;
  for (let k = 0; k < 6 && dy && hits(map, x, y + dy, radius); k++) dy = k < 5 ? dy / 2 : 0;
  y += dy;
  return { x, y };
}

// True if a circle of `radius` can slide a->b without touching a wall or window (sampled every 0.1 tile).
export function canWalk(map, a, b, radius) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.1);
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0;
    if (hits(map, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, radius)) return false;
  }
  return true;
}
