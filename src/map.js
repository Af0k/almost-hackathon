import { CONFIG } from './config.js';

const solidCh = (c) => c === '#' || c === 'G' || c === 'L' || c === 'X' || c === ' '; // 'X' = a closed exit gate tile in the outer wall (opens to '.'); ' ' = outside the arena; '=' = the exit line (floor)

export function parseMap(rows) {
  const map = { w: rows[0].length, h: rows.length, tiles: rows.map((r) => [...r]),
    gens: [], windows: [], pallets: [], chests: [], lockers: [], gates: [], hatchSpots: [], survivorSpawn: null, hunterSpawn: null };
  map.tiles.forEach((row, y) => row.forEach((c, x) => {
    const p = { x: x + 0.5, y: y + 0.5 };
    if (c === 'G') map.gens.push({ id: `g${map.gens.length}`, ...p });
    else if (c === 'C') map.chests.push({ id: `c${map.chests.length}`, ...p });
    else if (c === 'L') { // locker: the door looks away from the '#' it stands against (two walls = a corner: diagonal)
      let fx = 0, fy = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rows[y + dy]?.[x + dx] === '#') { fx -= dx; fy -= dy; }
      const n = Math.hypot(fx, fy) || 1;
      map.lockers.push({ id: `l${map.lockers.length}`, ...p, face: { x: fx / n + 0, y: fy / n + 0 } });
    }
    else if (c === 'W') map.windows.push({ key: `${x},${y}`, ...p });
    else if (c === 'P') map.pallets.push({ key: `${x},${y}`, ...p });
    else if (c === 'X') { // a run of 'X' along a wall is one gate
      const g = map.gates.find((q) => q.tiles.some(([a, b]) => Math.abs(a - x) + Math.abs(b - y) === 1));
      if (g) g.tiles.push([x, y]); else map.gates.push({ id: `x${map.gates.length}`, tiles: [[x, y]] });
    }
    else if (c === 'O') map.hatchSpots.push(p);
    else if (c === 'S') map.survivorSpawn = p;
    else if (c === 'H') map.hunterSpawn = p;
  }));
  for (const g of map.gates) { g.x = g.tiles.reduce((a, [x]) => a + x, 0) / g.tiles.length + 0.5; g.y = g.tiles.reduce((a, [, y]) => a + y, 0) / g.tiles.length + 0.5; }
  const levers = [];
  map.tiles.forEach((row, y) => row.forEach((c, x) => { if (c === 'V') levers.push({ x: x + 0.5, y: y + 0.5 }); }));
  for (const g of map.gates) g.lever = levers.sort((a, b) => Math.hypot(a.x - g.x, a.y - g.y) - Math.hypot(b.x - g.x, b.y - g.y))[0] ?? null; // 'V' = the lever beside a gate: the nearest one
  return map;
}

export const tileAt = (map, tx, ty) => map.tiles[ty]?.[tx];

export const isSolid = (map, tx, ty) => {
  const c = tileAt(map, tx, ty);
  return c === undefined || solidCh(c);
};

// Locker cabinet, LOCKER_W along the wall x LOCKER_D deep, back flush to the wall band: centre, angle of `face`, outline points, and for a corner one
// the triangle between its back and the corner (filled, so it reads as a corner cabinet). At a wall end it slides along the wall so it never overhangs.
export function lockerGeom(map, l) {
  const f = l.face, w = CONFIG.LOCKER_W / 2, d = CONFIG.LOCKER_D / 2, back = 1 - CONFIG.WALL_THICKNESS / 2, ang = Math.atan2(f.y, f.x) - Math.PI / 2;
  let x, y, tri = null;
  if (f.x && f.y) { // corner: the back corners touch both walls
    const t = back * Math.SQRT2 - w, sx = Math.sign(f.x), sy = Math.sign(f.y);
    x = l.x - f.x * (t - d); y = l.y - f.y * (t - d);
    const mx = l.x - f.x * t, my = l.y - f.y * t, ex = f.y, ey = -f.x;
    tri = [[mx + ex * w, my + ey * w], [mx - ex * w, my - ey * w], [l.x - sx * back, l.y - sy * back]];
  } else {
    x = l.x - f.x * (back - d); y = l.y - f.y * (back - d);
    const bx = Math.floor(l.x) - f.x, by = Math.floor(l.y) - f.y, ax = f.y ? 1 : 0, ay = f.x ? 1 : 0, wall = (i, j) => '#WPDe'.includes(tileAt(map, i, j) ?? '');
    const s = w - CONFIG.WALL_THICKNESS / 2, plus = wall(bx + ax, by + ay), minus = wall(bx - ax, by - ay);
    if (plus !== minus) { x += (plus ? s : -s) * ax; y += (plus ? s : -s) * ay; } // the wall behind ends here: keep the cabinet on it
  }
  const c = Math.cos(ang), sn = Math.sin(ang), rect = [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [x + u * c - v * sn, y + u * sn + v * c]);
  return { x, y, ang, tri, pts: tri ? [...rect, ...tri] : rect };
}

// Solid rects [x0, y0, x1, y1] (world coords) of one tile. '#': centre square + arms to '#','W','P','D' neighbours (short ones to a 'd' doorway);
// 'W'/'D' (body only, `sight` = false): a band across the tile along the wall line; 'G' (body only): whole tile; out of map: whole tile.
export function solidRects(map, tx, ty, sight = false) {
  const c = tileAt(map, tx, ty), h = CONFIG.WALL_THICKNESS / 2, cx = tx + 0.5, cy = ty + 0.5;
  if (c === 'L') { // a locker blocks sight and bodies by its cabinet (a whole tile cast a shadow off the drawn one)
    const g = lockerGeom(map, map.lockers.find((l) => l.x === cx && l.y === cy) ?? { x: cx, y: cy, face: { x: 0, y: 1 } });
    const pts = sight && g.tri ? g.tri : g.pts, xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]); // shortcut: the 45° one is a bounding box; for sight only its corner part, or the box casts a square shadow past the slanted front
    return [[Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]];
  }
  if (c === 'X') return [[tx, ty, tx + 1, ty + 1]];
  if (c === 'G') return sight ? [] : [[tx, ty, tx + 1, ty + 1]]; // author: a generator does not block sight
  if (c === undefined || c === ' ') return [[tx, ty, tx + 1, ty + 1]];
  if (c === '#') {
    const r = [[cx - h, cy - h, cx + h, cy + h]];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
      if ('#WPDde'.includes(tileAt(map, tx + dx, ty + dy) ?? '.')) { // 'd' doorway (floor): the jambs leave 1 + DOORWAY_EXTRA clear, as thin walls alone leave 1.6
        const a = tileAt(map, tx + dx, ty + dy) === 'd' ? 0.5 - CONFIG.DOORWAY_EXTRA / 2 : 0.5;
        r.push(dx ? [dx > 0 ? cx : cx - a, cy - h, dx > 0 ? cx + a : cx, cy + h] : [cx - h, dy > 0 ? cy : cy - a, cx + h, dy > 0 ? cy + a : cy]);
      }
    return r;
  }
  if (c === 'e') { // a wall end shorter than a tile (author: half-tile steps): a WALL_STUB long band off the '#' it sticks out of; the rest of the tile is floor
    const s = CONFIG.WALL_STUB, n = [[1, 0], [-1, 0], [0, 1], [0, -1]].find(([dx, dy]) => tileAt(map, tx + dx, ty + dy) === '#');
    if (!n) return [];
    const [dx, dy] = n;
    return [dx ? [dx > 0 ? tx + 1 - s : tx, cy - h, dx > 0 ? tx + 1 : tx + s, cy + h] : [cx - h, dy > 0 ? ty + 1 - s : ty, cx + h, dy > 0 ? ty + 1 : ty + s]];
  }
  if (sight || !'WD'.includes(c)) return [];
  return isHoriz(map, tx, ty) ? [[cx - h, ty, cx + h, ty + 1]] : [[tx, cy - h, tx + 1, cy + h]];
}

// shortcut: samples every 0.05 tile, can clip a corner exactly; upgrade to DDA if it matters.
export function hasLineOfSight(map, a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05);
  for (let i = 0; i <= n; i++) {
    const t = n ? i / n : 0, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
    if (solidRects(map, Math.floor(x), Math.floor(y), true).some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) return false;
  }
  return true;
}

// A body can overlap a thin wall's tile: use the nearest open neighbour in clear sight, never one across the wall.
function openTile(map, p) {
  const x = Math.floor(p.x), y = Math.floor(p.y);
  let best = [x, y], bd = Infinity;
  if (!isSolid(map, x, y)) return best;
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const c = { x: x + dx + 0.5, y: y + dy + 0.5 }, d = Math.hypot(c.x - p.x, c.y - p.y);
    if (d < bd && !isSolid(map, x + dx, y + dy) && hasLineOfSight(map, p, c)) { best = [x + dx, y + dy]; bd = d; }
  }
  return best;
}

// cost(tx, ty) = extra tiles of effort for entering a tile (>= 0); null = plain BFS
export function findPath(map, from, to, isBlocked = () => false, cost = null) {
  const key = (x, y) => y * map.w + x;
  const [sx, sy] = openTile(map, from), [tx, ty] = openTile(map, to);
  const snapped = sx !== Math.floor(from.x) || sy !== Math.floor(from.y);
  const prev = new Map([[key(sx, sy), null]]);
  const done = (x, y) => {
    const path = [];
    for (let k = key(x, y); prev.get(k) !== null; k = prev.get(k)) path.unshift({ x: (k % map.w) + 0.5, y: Math.floor(k / map.w) + 0.5 });
    if (snapped) path.unshift({ x: sx + 0.5, y: sy + 0.5 });
    return path;
  };
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  if (cost) { // Dijkstra on a binary min-heap of [dist, x, y]
    const best = new Map([[key(sx, sy), 0]]), heap = [[0, sx, sy]];
    const less = (i, j) => heap[i][0] < heap[j][0];
    const swap = (i, j) => { [heap[i], heap[j]] = [heap[j], heap[i]]; };
    while (heap.length) {
      const [d, x, y] = heap[0], last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0, c; (c = 2 * i + 1) < heap.length; i = c) {
          if (c + 1 < heap.length && less(c + 1, c)) c++;
          if (!less(c, i)) break;
          swap(i, c);
        }
      }
      if (d > best.get(key(x, y))) continue;
      if (x === tx && y === ty) return done(x, y);
      for (const [dx, dy] of DIRS) {
        const nx = x + dx, ny = y + dy;
        if (isSolid(map, nx, ny) || isBlocked(nx, ny)) continue;
        const nd = d + 1 + cost(nx, ny);
        if (nd >= (best.get(key(nx, ny)) ?? Infinity)) continue;
        best.set(key(nx, ny), nd); prev.set(key(nx, ny), key(x, y));
        heap.push([nd, nx, ny]);
        for (let i = heap.length - 1, p; i > 0 && less(i, (p = (i - 1) >> 1)); i = p) swap(i, p);
      }
    }
    return null;
  }
  const queue = [[sx, sy]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    if (x === tx && y === ty) return done(x, y);
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (isSolid(map, nx, ny) || isBlocked(nx, ny) || prev.has(key(nx, ny))) continue;
      prev.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  return null;
}

// 'P' = standing pallet (floor), 'D' = dropped pallet (blocks bodies, not sight; BFS still passes so the hunter plans to break it)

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
      for (const [x0, y0, x1, y1] of solidRects(map, tx, ty)) {
        const cx = Math.max(x0, Math.min(x, x1)), cy = Math.max(y0, Math.min(y, y1));
        if ((x - cx) ** 2 + (y - cy) ** 2 < r * r) return true;
      }
    }
  return false;
}

// unit normal from the nearest solid point within `reach` of (x, y) towards (x, y), or null
function contactNormal(map, x, y, reach) {
  let best = null;
  for (let ty = Math.floor(y - reach); ty <= Math.floor(y + reach); ty++)
    for (let tx = Math.floor(x - reach); tx <= Math.floor(x + reach); tx++)
      for (const [x0, y0, x1, y1] of solidRects(map, tx, ty)) {
        const nx = x - Math.max(x0, Math.min(x, x1)), ny = y - Math.max(y0, Math.min(y, y1)), d = Math.hypot(nx, ny);
        if (d > 1e-9 && d <= reach && (!best || d < best.d)) best = { x: nx / d, y: ny / d, d };
      }
  return best;
}

// a blocked step is halved until it fits, so fast moves (lunge) still reach the wall
export function moveWithCollision(map, pos, dx, dy, radius) {
  let { x, y } = pos;
  const [dx0, dy0] = [dx, dy];
  for (let k = 0; k < 6 && dx && hits(map, x + dx, y, radius); k++) dx = k < 5 ? dx / 2 : 0;
  x += dx;
  for (let k = 0; k < 6 && dy && hits(map, x, y + dy, radius); k++) dy = k < 5 ? dy / 2 : 0;
  y += dy;
  // what the walls ate slides along the tangent of the touched surface: zero on a flat face, round a corner
  let rx = dx0 - dx, ry = dy0 - dy;
  const n = (rx || ry) && contactNormal(map, x, y, radius + 0.01);
  if (n) {
    const into = rx * n.x + ry * n.y;
    rx -= into * n.x; ry -= into * n.y;
    for (let k = 0; k < 6 && Math.hypot(rx, ry) > 1e-9 && hits(map, x + rx, y + ry, radius); k++) [rx, ry] = k < 5 ? [rx / 2, ry / 2] : [0, 0];
    x += rx; y += ry;
  }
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
