// «Навчання»: кроки на справжній карті. Кожен крок: enter(s) готує стан, done(s, ev, t) — чи виконано, mark(s) — що підсвітити.
import { CONFIG } from './config.js';
import { power } from './game.js';
import { hasLineOfSight } from './map.js';

const OK_TIME = 1; // s of «Готово!» before the next step
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const nearest = (s, list) => list.slice().sort((a, b) => dist(a, s.survivor) - dist(b, s.survivor))[0] ?? null;
const tilesOf = (s, ch) => s.map.tiles.flatMap((row, y) => [...row].flatMap((c, x) => c === ch ? [{ x: x + 0.5, y: y + 0.5 }] : []));
const give = (s, kind, rarity = 0) => { s.survivor.item = { kind, rarity, charges: CONFIG.ITEM_CHARGES[kind][rarity] }; };

// asleep: far away, stunned forever (update() returns before moving or swinging), not chasing (chase music follows the state)
function sleep(s) {
  const h = s.hunter, p = [s.map.hunterSpawn, s.map.survivorSpawn].sort((a, b) => dist(b, s.survivor) - dist(a, s.survivor))[0];
  Object.assign(h, { x: p.x, y: p.y, stunUntil: Infinity, state: 'patrol', lastSeen: null, target: null, path: null, lunge: null, opening: null, breaking: null, vault: null, blindUntil: -Infinity });
}

// awake: a free tile ~8 tiles off (in sight if possible), and a noise on the survivor so he comes
function wake(s) {
  const sv = s.survivor, free = tilesOf(s, '.').filter((p) => Math.abs(dist(p, sv) - 8) < 2);
  const p = free.find((p) => hasLineOfSight(s.map, p, sv)) ?? free[0];
  if (p) Object.assign(s.hunter, { x: p.x, y: p.y, seen: [] });
  s.hunter.stunUntil = -Infinity;
  s.noises.push({ x: sv.x, y: sv.y, t: s.now, radius: Infinity });
}

function where(s, p) {
  if (!p) return '';
  const dx = p.x - s.survivor.x, dy = p.y - s.survivor.y, h = Math.abs(dx) < 2 ? '' : dx > 0 ? 'праворуч' : 'ліворуч', v = Math.abs(dy) < 2 ? '' : dy > 0 ? 'нижче' : 'вище';
  return ` Найближчий позначено кільцем, до нього веде стрілка: ${Math.round(Math.hypot(dx, dy))} кл., ${[h, v].filter(Boolean).join(' й ') || 'поруч'}.`;
}

const hasEv = (ev, type) => ev.some((e) => e.type === type);
const ask = (s, t) => { if (s.questions.length) s.quiz = { question: s.questions[t.q++ % s.questions.length], until: s.now + 60 }; }; // 60 s: time to read the step text too
const gen = (s) => nearest(s, s.gens.filter((g) => !g.fixed));
const lever = (s) => nearest(s, s.gates.filter((g) => g.lever && g.slideStart == null).map((g) => g.lever));
function powerAll(s) { // the other generators count as fixed: the gates get power
  for (const g of s.gens) if (s.gens.filter((x) => x.fixed).length < CONFIG.GENS_REQUIRED) Object.assign(g, { stage: CONFIG.GEN_STAGES, fixed: true, regressing: false }); // HUD reads 3/3, not 5/3
  if (!s.powered) power(s);
}

export const STEPS = [
  { text: 'Рух: WASD або стрілки. Пройди кілька клітинок.', enter: (s, t) => { t.from = { x: s.survivor.x, y: s.survivor.y }; },
    done: (s, ev, t) => dist(s.survivor, t.from) >= 3 },
  // Біг: Shift into a wall is no run, so the speed counts too
  { text: 'Біг: тримай Shift під час руху. Біг гучніший і лишає сліди, мисливець їх бачить.', enter: (s, t) => { t.ran = null; },
    done: (s, ev, t) => { if (!s.survivor.running || Math.hypot(s.survivor.vx, s.survivor.vy) <= s.survivor.walkSpeed) { t.ran = null; return false; } t.ran ??= s.now; return s.now - t.ran >= 1.5; } },
  { text: 'Генератор: підійди й натисни E. Виправ код і натисни «Запустити тести». Кнопка «Інструменти» (у тебе ящик інструментів) підказує рядок із помилкою.', mark: gen,
    enter: (s) => { if (!s.survivor.item) give(s, 'toolbox'); }, done: (s, ev) => hasEv(ev, 'stage') },
  { text: 'Вікторина: відповідай правильно на питання. У матчі помилка чи пропущений час дає гучний «бах», його чує мисливець.',
    enter: (s, t) => { t.q = 0; t.note = ''; ask(s, t); },
    tick: (s, t, ev) => { if (!s.quiz && !hasEv(ev, 'quizOk')) { t.note = 'Неправильно: у матчі тут був би «бах», і мисливець почув би тебе. Ось інше питання. '; ask(s, t); } },
    done: (s, ev) => hasEv(ev, 'quizOk') },
  { text: 'Сундук: підійди й тримай E 3 секунди, отримаєш предмет.', mark: (s) => nearest(s, s.chests.filter((c) => !c.opened)), done: (s, ev) => hasEv(ev, 'chest') },
  { text: 'Вікно: біля вікна натисни пробіл, щоб перелізти. З бігу (розбіг щонайменше 1,8 клітинки) швидше, але гучно: мисливець чує точне місце.', mark: (s) => nearest(s, s.map.windows),
    tick: (s, t, ev) => { if (hasEv(ev, 'vault') && s.survivor.vault?.pallet) t.note = 'Це палета, а треба вікно. '; },
    done: (s, ev) => hasEv(ev, 'vault') && !s.survivor.vault?.pallet },
  { text: 'Палета: мисливець іде на тебе. Біля стоячої палети натисни пробіл, щоб скинути її. Якщо він під нею, він оглушений.', hunt: true,
    mark: (s) => nearest(s, tilesOf(s, 'P')),
    tick: (s, t, ev) => { if (hasEv(ev, 'palletDrop') && !hasEv(ev, 'palletStun')) t.note = 'Мимо: скидай палету, коли мисливець під нею. Біжи до іншої. '; },
    done: (s, ev) => hasEv(ev, 'palletStun') || (hasEv(ev, 'palletDrop') && !tilesOf(s, 'P').length) }, // no standing pallet left: a drop is enough
  { text: 'Шафа: стань перед дверцятами й натисни E, щоб залізти. Мисливець пройде повз. Потім E, щоб вилізти. Поранений стогне навіть у шафі, і мисливець, почувши це, відчинить її, тож ховайся цілим.', mark: (s) => nearest(s, s.map.lockers),
    tick: (s, t, ev) => {
      const L = s.survivor.locker;
      if (s.survivor.hits >= 1 && !L) { s.survivor.hits = 0; s.survivor.healFrac = 0; t.note = 'Тебе вилікувано: поранений у шафі стогне, і мисливець знайшов би тебе. '; } // a hit from the pallet step must not spoil this one
      if (L?.phase === 'in' && !t.woke && !t.loud) { if (L.fast) { t.loud = true; t.note = 'З бігу гучно: у матчі мисливець почув би й схопив тебе. Вилізь і залізь пішки. '; } else { t.woke = true; wake(s); } }
      if (t.woke) s.hunter.opening = null; // he walks by but never opens it
      if (t.woke && !t.passed) { // passed: he came to the locker, then walked 5 tiles off (or stood there 6 s: then he leaves)
        const d = dist(s.hunter, s.survivor);
        if (d < 2.5) t.near ??= s.now;
        if (t.near != null && (d > 5 || s.now - t.near > 6)) { t.passed = true; sleep(s); t.note = 'Він пішов. Тепер E, щоб вилізти. '; }
      }
      if (hasEv(ev, 'lockerOut') && t.loud) t.loud = false; // the note stays: climb in again on foot
      else if (hasEv(ev, 'lockerOut') && !t.passed) { sleep(s); Object.assign(t, { woke: false, near: null, note: 'Зарано: дочекайся, поки мисливець пройде повз. Залізь у шафу ще раз. ' }); }
    },
    enter: (s, t) => { Object.assign(t, { woke: false, near: null, passed: false, loud: false }); }, done: (s, ev, t) => t.passed && hasEv(ev, 'lockerOut') },
  { text: 'Ліхтарик: тобі дали ліхтарик. Наведи мишку на мисливця й тримай ПКМ (або F): промінь звужується, і коли зійдеться, спалах осліпить його. Світи в обличчя, коли він дивиться на тебе; поки світиш, ти лише йдеш. Тут він легкий і від світла не відвертається, а в матчі середній і важкий завжди відвертаються від світла (за 0,5 і 0,3 с), тож сліпи їх, коли він не може повернути голову: перелазить вікно, оглушений палетою, ламає палету чи генератор.', hunt: true,
    enter: (s) => { if (s.survivor.item?.kind !== 'flashlight') give(s, 'flashlight', 2); },
    tick: (s, t) => { const it = s.survivor.item; if (it?.kind !== 'flashlight' || it.charges <= 0) { give(s, 'flashlight', 2); t.note = 'Ось новий ліхтарик. '; } },
    done: (s, ev) => hasEv(ev, 'blind') },
  { text: 'Поранення: мисливець ударить раз (тут не можна програти). Потім тримай ПКМ (або H) з аптечкою, щоб вилікуватися. Поки тримаєш, рух не збиває лікування; відпустиш, і прогрес лишиться.', hunt: true, enter: (s, t) => { t.kit = false; },
    tick: (s, t) => { if (s.survivor.hits >= 1 && !t.kit) { t.kit = true; sleep(s); } if (t.kit && s.survivor.hits >= 1 && s.survivor.item?.kind !== 'medkit') give(s, 'medkit'); }, done: (s, ev) => hasEv(ev, 'heal') },
  { text: 'Люк: у матчі він відкривається, коли полагоджено два генератори; E на відкритому люку — стрибок і втеча. Тут він зачинений: просто підійди до нього.',
    enter: (s) => { s.hatch.closed = true; }, mark: (s) => s.hatch, done: (s) => dist(s.survivor, s.hatch) < 1.5 },
  { text: 'Важіль: генератори зараховано, ворота живлені. Стань біля щитка й тримай E 10 секунд, поки ворота не відчиняться.', mark: lever,
    enter: powerAll, done: (s, ev) => hasEv(ev, 'gateOpen') },
  { text: 'Вихід: пройди крізь ворота до зеленої лінії в кінці коридору.', mark: (s) => nearest(s, s.gates.filter((g) => g.slideStart != null)),
    enter: (s) => { powerAll(s); if (!s.gates.some((g) => g.slideStart != null)) { const g = nearest(s, s.gates); g.slideStart = s.now - CONFIG.GATE_SLIDE_TIME; } },
    done: (s) => s.status === 'won' },
];

export function createTutorial(s) {
  const t = { i: -1, okAt: null };
  const go = (i) => {
    t.i = i; t.okAt = null; t.note = ''; s.quiz = null; s.mark = null;
    if (i >= STEPS.length) return;
    const st = STEPS[i];
    sleep(s);
    st.enter?.(s, t);
    if (st.hunt) wake(s);
  };
  go(0);
  return {
    skip: () => go(t.i + 1),
    // call each frame after step(), before the events are consumed
    tick(ev) {
      if (t.i >= STEPS.length) return { finished: true };
      const st = STEPS[t.i];
      if (t.okAt === null) {
        st.tick?.(s, t, ev);
        if (st.done(s, ev, t)) t.okAt = s.now;
      } else if (s.now - t.okAt >= OK_TIME || s.status !== 'playing') go(t.i + 1);
      if (t.i >= STEPS.length) return { finished: true };
      const cur = STEPS[t.i], p = cur.mark?.(s) ?? null;
      s.mark = t.okAt === null && p ? { x: p.x, y: p.y } : null;
      return { n: t.i + 1, total: STEPS.length, text: t.okAt === null ? t.note + cur.text + where(s, p) : 'Готово!', finished: false };
    },
  };
}
