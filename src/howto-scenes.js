// Малюнки для екрана «Як грати»: кадри гри, намальовані справжнім render(). Стан збирає buildScene (без canvas, тестується), малює drawScene.
import { parseMap } from './map.js';
import { createGame } from './game.js';
import { updateScratches } from './scratches.js';
import { render } from './render.js';
import { CONFIG } from './config.js';
import { TASKS } from '../data/tasks.js';

export const SCENE_W = 560, SCENE_H = 360; // 14x9 клітинок при TILE_PX 40: карта 14x9 вміщається цілком, камера нерухома (render з bare: без HUD, віньєтки й підказок)

const ROOMS = {
  basics: ['##############', '#........#...#', '#...G....#...#', '#.........G..#', '#.S..........#', '#............#', '#............#', '#..........EH#', '##############'],
  generators: ['##############', '#...#........#', '#...#.....G..#', '#...........E#', '#.....G......#', '#............#', '#..#####.....#', '#S..........H#', '##############'],
  hunter: ['##############', '#....#.......#', '#....#.......#', '#....#.......#', '#....#.......#', '#............#', '#............#', '#S.........EH#', '##############'],
  // петля навколо Г-подібного блоку: вікно у верхній стіні, палета у перемичці правого коридору
  chase: ['##############', '#............#', '#............#', '#..###W###...#', '#..#.....#...#', '#..#.....##P##', '#..#.....#...#', '#E.........HS#', '##############'],
  items: ['##############', '#.....#......#', '#.....#......#', '#.........C..#', '#............#', '#............#', '#............#', '#S.........EH#', '##############'],
};

const lcg = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; // однакові подряпини щоразу

const put = (e, x, y, dx = 1, dy = 0) => { e.x = x; e.y = y; e.dir = { x: dx, y: dy }; if (e.face) e.face = { x: dx, y: dy }; };

const STAGE = {
  basics: (s) => { put(s.survivor, 2.5, 4.5, 0.7, -0.7); s.gens.forEach((g, i) => { g.stage = i ? 3 : 1; g.fixed = i > 0; }); s.hunterAt = Infinity; },
  generators: (s) => { put(s.survivor, 6.5, 5.55, 0, -1); s.gens[1].stage = 1; s.survivor.action = { start: s.now - 1, time: 3 }; s.hunterAt = Infinity; },
  hunter: (s) => { // біг лишає подряпини за вижилим; мисливець дивиться на нього, світло в конусі, стіна відкидає тінь
    const sv = s.survivor; sv.running = true; sv.vx = 6; sv.vy = 0; put(sv, 6.4, 5.2);
    for (let i = 0; i < 4; i++) { s.now += 0.1; sv.x += 0.6; updateScratches(s, 0.1); }
    sv.running = false; sv.vx = 0; s.now += 0.5;
    put(s.hunter, 4.4, 5, 1, 0.1);
  },
  chase: (s) => { // вижилий біжить униз до палети, мисливець за ним по тій самій петлі за 3 клітинки, світло на ній, палета попереду
    put(s.survivor, 11.5, 4.2, 0, 1); s.survivor.running = true; put(s.hunter, 11.5, 1.2, 0, 1); s.hunter.state = 'chase';
  },
  items: (s) => { // поранений (кров), відкритий сундук, предмет на землі й аптечка в руках
    const sv = s.survivor; put(sv, 8, 4.8); sv.hits = 1; sv.item = { kind: 'medkit', charges: 1 };
    s.now = 5; s.chests[0].opened = true; s.hunterAt = Infinity;
    s.ground.push({ x: 9.4, y: 4.6, item: { kind: 'flashlight', charges: 2 * CONFIG.FLASH_BLIND_AFTER } });
    [[3, 5.6], [4.2, 5.2], [5.3, 5], [6.4, 4.9], [7.2, 4.8]].forEach(([x, y], i) => s.blood.push({ x, y, t: s.now - 4 + i * 0.8 }));
  },
};

export function buildScene(id) {
  const s = createGame({ map: parseMap(ROOMS[id]), tasks: TASKS, perks: id === 'hunter' ? ['pathfinder'] : [], rng: lcg(7) }); // «Слідопит» лише щоб render показав подряпини
  STAGE[id](s);
  return s;
}

export function drawScene(canvas, id) {
  canvas.width = SCENE_W; canvas.height = SCENE_H;
  render(canvas.getContext('2d'), buildScene(id), { reducedMotion: true, bare: true });
}

// Схема клавіатури: <kbd> розташовано як на клавіатурі, підписи з тексту правил.
const k = (...keys) => keys.map((x) => `<kbd>${x}</kbd>`).join('');
const KEYS = `<div class="keys">
<div class="key"><div class="cluster">${k('W')}<br>${k('A', 'S', 'D')}</div><span>Рух пішки</span></div>
<div class="key"><div class="cluster">${k('↑')}<br>${k('←', '↓', '→')}</div><span>Те саме стрілками</span></div>
<div class="key"><div>${k('Shift')}</div><span>Тримати: біг (гучно, лишає сліди)</span></div>
<div class="key"><div>${k('Пробіл')}</div><span>Перелізти вікно або скинути палету</span></div>
<div class="key"><div>${k('E')}</div><span>Генератор, предмет, люк; тримати: сундук, важіль воріт</span></div>
<div class="key"><div>${k('H')}</div><span>Тримати: лікуватися</span></div>
<div class="key"><div>${k('F')}</div><span>Тримати: світити ліхтариком</span></div>
<div class="key"><div>${k('M')}</div><span>Звук увімк. і вимк.</span></div>
<div class="key"><div>${k('Esc')}</div><span>Вийти з редактора</span></div>
</div>`;

// кладе малюнок сцени id в елемент el (id 'keys': HTML-схема, інакше canvas)
export function fillScene(el, id) {
  if (id === 'keys') { el.innerHTML = KEYS; return; }
  const c = document.createElement('canvas');
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Кадр із гри');
  el.replaceChildren(c); drawScene(c, id);
}
