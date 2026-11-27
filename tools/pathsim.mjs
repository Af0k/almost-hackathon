const root = new URL('../src/', import.meta.url).href;
const { parseMap, findPath, canWalk, moveWithCollision, isSolid } = await import(root + 'map.js');
const { MAP_ROWS } = await import(root + 'map-data.js');
const { CONFIG } = await import(root + 'config.js');
const { hunterCost } = await import(root + 'hunter.js');
const map = parseMap(MAP_ROWS);
const [X0, X1, Y0, Y1] = process.argv.slice(2).map(Number);
const blockW = (x, y) => map.tiles[y][x] === 'W';
const floor = [];
for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) if (!isSolid(map, x, y) && !'WD'.includes(map.tiles[y][x])) floor.push({ x: x + 0.5, y: y + 0.5 });
const fails = []; let n = 0;
for (const [i, a] of floor.entries()) for (const [j, g] of floor.entries()) { if ((i * 7 + j) % 23) continue;
  if (a === g || !findPath(map, a, g, blockW, hunterCost(map))) continue;
  n++;
  const h = { ...a }; let ok = false;
  for (let i = 0; i < 60 * 40; i++) {
    const path = findPath(map, h, g, blockW, hunterCost(map));
    if (!path) break;
    let t = path.length ? path[0] : g;
    for (let k = 0; k < Math.min(CONFIG.PATH_LOOKAHEAD, path.length); k++) if (canWalk(map, h, path[k], CONFIG.ENTITY_RADIUS)) t = path[k];
    const d = Math.hypot(t.x - h.x, t.y - h.y), step = CONFIG.HUNTER_SPEED / 60;
    if (!path.length && d < 0.1) { ok = true; break; }
    if (d <= step) { h.x = t.x; h.y = t.y; } else Object.assign(h, moveWithCollision(map, h, (t.x - h.x) / d * step, (t.y - h.y) / d * step, CONFIG.ENTITY_RADIUS));
  }
  if (!ok) fails.push(`${a.x},${a.y} -> ${g.x},${g.y} stuck at ${h.x.toFixed(2)},${h.y.toFixed(2)}`);
}
console.log(`pairs ${n}, fails ${fails.length}`); console.log(fails.slice(0, 15).join('\n'));
