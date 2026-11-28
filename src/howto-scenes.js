// Малюнки для екрана «Як грати»: кадри гри, намальовані справжнім render(). Стан збирає buildScene (без canvas, тестується), малює drawScene.
import { parseMap } from './map.js';
import { createGame } from './game.js';
import { updateScratches } from './scratches.js';
import { render } from './render.js';
import { CONFIG } from './config.js';
import { TASKS } from '../data/tasks.js';

export const SCENE_W = 480, SCENE_H = 320; // 12x8 клітинок при TILE_PX 40: карта 12x8 вміщається цілком, камера нерухома

// Верхні два рядки закриває панель HUD гри, тому дія відбувається нижче.
const ROOMS = {
  basics: ['############', '#..........#', '#........E.#', '#.G........#', '#..S...G...#', '#..........#', '#......G..H#', '############'],
  generators: ['############', '#.........E#', '#........G.#', '#..........#', '#.....SG...#', '#..........#', '#.G.......H#', '############'],
  hunter: ['############', '#..........#', '#.........E#', '#..........#', '#..........#', '#..........#', '#.S.......H#', '############'],
  chase: ['############', '#.....#....#', '#.....W...E#', '#.....#....#', '#..........#', '#.....D....#', '#.S...#...H#', '############'],
  items: ['############', '#..........#', '#.........E#', '#..........#', '#...C......#', '#..........#', '#.S.......H#', '############'],
};

const lcg = (seed) => () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; // однакові подряпини щоразу

const put = (e, x, y, dx = 1, dy = 0) => { e.x = x; e.y = y; e.dir = { x: dx, y: dy }; if (e.face) e.face = { x: dx, y: dy }; };

const STAGE = {
  basics: (s) => { put(s.survivor, 3.5, 4.5); s.gens.forEach((g, i) => { g.stage = i ? 3 : 1; g.fixed = i > 0; }); s.hunterAt = Infinity; },
  generators: (s) => { put(s.survivor, 6.5, 4.5); s.gens[1].stage = 1; s.hunterAt = Infinity; },
  hunter: (s) => { // біг лишає подряпини за вижилим; мисливець дивиться на нього, світло в конусі
    const sv = s.survivor; sv.running = true; sv.vx = 6; sv.vy = 0; put(sv, 6.5, 5.5);
    for (let i = 0; i < 6; i++) { s.now += 0.1; sv.x += 0.6; updateScratches(s, 0.1); }
    sv.running = false; sv.vx = 0; s.now += 0.5;
    put(s.hunter, 5, 5.5);
  },
  chase: (s) => { put(s.survivor, 7.5, 5.5, -1, 0); put(s.hunter, 4.5, 5.5); s.hunter.state = 'chase'; },
  items: (s) => { // поранений (кров), відкритий сундук, предмет на землі й аптечка в руках
    const sv = s.survivor; put(sv, 5.5, 5.5); sv.hits = 1; sv.item = { kind: 'medkit', charges: 1 };
    s.now = 5; s.chests[0].opened = true; s.hunterAt = Infinity;
    s.ground.push({ x: 5.2, y: 4.9, item: { kind: 'flashlight', charges: 2 * CONFIG.FLASH_BLIND_AFTER } });
    [[2.2, 5.9], [3.1, 5.7], [4.0, 5.6], [4.8, 5.5]].forEach(([x, y], i) => s.blood.push({ x, y, t: s.now - 4 + i }));
  },
};

export function buildScene(id) {
  const s = createGame({ map: parseMap(ROOMS[id]), tasks: TASKS, perks: id === 'hunter' ? ['pathfinder'] : [], rng: lcg(7) }); // «Слідопит» лише щоб render показав подряпини
  STAGE[id](s);
  return s;
}

export function drawScene(canvas, id) {
  canvas.width = SCENE_W; canvas.height = SCENE_H;
  render(canvas.getContext('2d'), buildScene(id), { reducedMotion: true });
}

// Схема клавіатури: <kbd> розташовано як на клавіатурі, підписи з тексту правил.
const k = (...keys) => keys.map((x) => `<kbd>${x}</kbd>`).join('');
const KEYS = `<div class="keys">
<div class="key"><div class="cluster">${k('W')}<br>${k('A', 'S', 'D')}</div><span>Рух пішки</span></div>
<div class="key"><div class="cluster">${k('↑')}<br>${k('←', '↓', '→')}</div><span>Те саме стрілками</span></div>
<div class="key"><div>${k('Shift')}</div><span>Тримати: біг (гучно, лишає сліди)</span></div>
<div class="key"><div>${k('Пробіл')}</div><span>Перелізти вікно або скинути палету</span></div>
<div class="key"><div>${k('E')}</div><span>Генератор, предмет; тримати: сундук</span></div>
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
