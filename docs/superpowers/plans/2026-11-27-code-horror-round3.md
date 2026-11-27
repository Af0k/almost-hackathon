# Code Horror — раунд 3: план реалізації

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Внести в гру всі 6 пунктів розділу «Раунд 3»: бачення виживальника з тінню за стінами, червоне світло мисливця, поранення (кров, стогін, перк «Залізна воля»), сундуки з аптечками й лікування, синтезований звук і візуальний прохід.

**Architecture:** Структура модулів лишається: логіка (`map`, `survivor`, `hunter`, `game`, `windows`, `runner`) — чисті функції без DOM, тестуються в Node; `ui.js`, `render.js`, `main.js` — тонкий шар поверх. Нові модулі: `src/vision.js` (полігон видимості, чиста функція), `src/sound.js` (події гри → назви звуків, чиста логіка), `src/synth.js` (Web Audio, лише браузер). Гра повідомляє про події через чергу `s.events`, яку `main.js` вичерпує щокадру.

**Tech Stack:** HTML + JavaScript (ES modules), Canvas 2D, Web Audio API, Pyodide у module Web Worker, `node --test`, `py -X utf8`. Жодних залежностей.

**Spec:** `docs/superpowers/specs/2026-11-27-code-horror-design.md` — обов'язковий розділ «Раунд 3: бачення, поранення, лікування, звук» (пп. 1–6). Він скасовує не-ціль «туман війни» і поглинає п. 7 «Візуал» попереднього розділу.

**Попередній план:** `docs/superpowers/plans/2026-11-27-code-horror-round2.md` (задачі 1–6 виконано; задача 7 «Візуал» не виконувалась і замінюється задачею 5 цього плану; рішення «темрява — лише атмосфера» з неї скасовано спеком).

## Global Constraints

- Без нових залежностей, без збирача, без аудіофайлів і вебшрифтів; структура модулів лишається. Нові файли — лише названі в задачах.
- Усі числа балансу й видимі гравцю ігрові параметри — в `src/config.js` (кольори й прозорості — константа `PALETTE` у `render.js`).
- Стартові значення зі спеку, підкручуються плейтестом:
  - бачення: 360° у радіусі ~10 клітинок, лише в прямій видимості; вікна не затуляють;
  - червоне світло: довжина ≈ дальності старту лунжу (`LUNGE_RANGE`);
  - кров: краплі кожні ~1 с, зникають за ~20 с; стогін кожні ~3–5 с, шум радіусом ~6;
  - сундуків 3–4; відкрити — тримати E ~3 с; гравець несе 1 предмет; лікування — стояти й тримати H ~10 с, рух або удар перериває.
- Не чіпати `data/tasks.js`, `data/questions.js`, `tools/check_tasks.py` — їх паралельно змінює інший агент.
- Інтерфейс українською, ідентифікатори англійською.
- Після кожної задачі всі три перевірки зелені: `node --test`, `py -X utf8 tests/test_harness.py`, `py -X utf8 tools/check_tasks.py`.
- Коміт після кожної задачі (`git add` лише файлів задачі), трейлер `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Після кожної задачі — рядок у `docs/time-log.md` (план/факт, хв) і рядок у `docs/diary.md`.
- Ручні перевірки: сервер `py -m http.server 8000 --bind 127.0.0.1` з кореня, сторінка `http://127.0.0.1:8000/?debug`. Chrome гальмує `requestAnimationFrame`, коли вкладку закрито іншим вікном: у перевірках крутити гру через `const m = await import('/src/game.js'); m.step(__state(), input, 0.05)` у консолі, а не чекати кадрів.

## Review Focus

1. Гравець і мисливець по різні боки вікна → мисливця видно, бо вікна не затуляють бачення (тест у Task 1).
2. Гравець рушив або отримав удар посеред відкриття сундука чи лікування → прогрес скидається, предмет не видається / не витрачається (тест у Task 3).
3. Гравець з аптечкою в руках тримає E біля сундука, або сундук уже відкритий → нічого не відбувається, сундук лишається закритим (тест у Task 3).
4. Етап генератора полагоджено між кадрами (результат Python приходить асинхронно) → звук етапу все одно грає, бо `step` чергу подій не чистить (тест у Task 4).
5. Кров, пролита до того, як мисливець втратив гравця, → бот за нею не йде і не ходить по колу старим слідом (тест у Task 2).

---

## Файли

```
src/config.js      нові числа: бачення, світло, кров, стогін, сундуки, лікування, серцебиття
src/vision.js      нове: visibilityPolygon(map, from, radius, rays, a0, span)
src/map.js         parseMap: тайл 'C' (сундук), map.chests
src/map-data.js    4 сундуки
src/survivor.js    item, action, lastHitAt, dir, stride; updateAction
src/hunter.js      пошук іде свіжою кров'ю; stride
src/game.js        s.events, кров, стогін, сундуки, лікування, події vault/stage
src/sound.js       нове: createSound(synth), beatInterval(d)
src/synth.js       нове: createSynth() на Web Audio
src/ui.js          третій перк «Залізна воля»
src/render.js      тінь поза баченням, червоне світло, кров, сундуки, HUD предмета, моделі й анімації
src/main.js        утримання E/H, черга подій → звук, перемикач звуку
index.html         кнопка звуку; стилі UI (Task 5)
docs/visual-direction.md                  напрям стилю (Task 5)
tests/vision.test.js, tests/sound.test.js нові
```

---

### Task 1: Бачення виживальника і червоне світло мисливця (пп. 1–2)

**Files:**
- Create: `src/vision.js`, `tests/vision.test.js`
- Modify: `src/config.js`, `src/render.js`

**Interfaces:**
- Produces: `visibilityPolygon(map, from: {x,y}, radius: number, rays: number, a0 = 0, span = 2 * Math.PI) -> Array<{x, y}>` — `rays + 1` точок під кутами `a0 + span * i / rays`, `i = 0..rays`; кожна — перший перетин променя з `isSolid`-клітинкою (межа клітинки) або точка на відстані `radius`. Вікна (`'W'`) і сундуки (`'C'`) не тверді — промінь іде крізь них (так само, як `hasLineOfSight`).
- Алгоритм: DDA по клітинках (Amanatides–Woo): крок до найближчої межі по x або y, поки пройдена відстань < `radius`; на твердій клітинці — повернути точку на межі. Без семплування по 0,05.
- Config: `VISION_RADIUS: 10`, `VISION_RAYS: 360`, `HUNTER_LIGHT_SPREAD_DEG: 40`. Довжина світла — `CONFIG.LUNGE_RANGE` (окремого числа немає, щоб світло не розійшлося з лунжем).

Рішення для `render`:
- Порядок малювання: тайли → статичні об'єкти (генератори, вікна, вихід; з Task 3 — сундуки) → тінь → у кліпі полігона бачення: кров (Task 2), кільця шуму, червоне світло, мисливець → гравець → віньєтка близькості → HUD.
- «Пам'ять місцевості»: стіни, підлога, генератори, вікна, вихід малюються завжди; поза полігоном їх притемнює тінь `PALETTE.shadow` (`rgba(0,0,0,0.72)`), заливка `evenodd` (прямокутник екрана + полігон). Усередині полігона — м'який радіальний градієнт до краю радіуса.
- Мисливець, його світло, кров і шум малюються лише всередині `ctx.clip()` полігона бачення — частково видимий мисливець обрізається по краю тіні.
- Червоне світло: `[h, ...visibilityPolygon(map, h, LUNGE_RANGE, 24, atan2(h.dir.y, h.dir.x) − spread/2, spread)]`, заливка радіальним градієнтом червоного від мисливця до прозорого на кінці. Стіни світло обрізають, вікна — ні.
- Віньєтка близькості мисливця лишається від відстані, не від видимості (радіус жаху відчутний і за стіною).

- [ ] **Step 1: Тести** (`tests/vision.test.js`)

```js
const room = parseMap(['#'.repeat(32), ...Array(30).fill('#' + '.'.repeat(30) + '#'), '#'.repeat(32)]);
test('open room: every ray reaches the radius', () => {
  const p = visibilityPolygon(room, { x: 16, y: 16 }, 10, 360);
  assert.equal(p.length, 361);
  for (const q of p) assert.ok(Math.abs(Math.hypot(q.x - 16, q.y - 16) - 10) < 1e-6);
});
test('a wall stops the ray at its face; a window does not', () => {
  // кімната з колоною '#' у клітинці (13,16) і вікном 'W' у (13,10)
  const p = visibilityPolygon(wallMap, { x: 10.5, y: 16.5 }, 10, 4);  // промінь 0 — вправо
  assert.ok(Math.abs(p[0].x - 13) < 1e-6 && Math.abs(p[0].y - 16.5) < 1e-6);
  const w = visibilityPolygon(wallMap, { x: 10.5, y: 10.5 }, 10, 4);
  assert.ok(Math.abs(w[0].x - 20.5) < 1e-6);                            // крізь вікно на повний радіус
});
test('a cone spans a0..a0+span', () => {
  const c = visibilityPolygon(room, { x: 16, y: 16 }, 2, 2, 0, Math.PI / 2);
  assert.equal(c.length, 3);
  assert.ok(Math.abs(c[2].x - 16) < 1e-6 && Math.abs(c[2].y - 18) < 1e-6);
});
test('the map edge is solid', () => {
  // from (1.5, 1.5) у кімнаті: промінь вліво зупиняється на x = 1
});
```

- [ ] **Step 2: Run** `node --test` → нові тести FAIL (`visibilityPolygon` не існує).
- [ ] **Step 3: Реалізувати** `visibilityPolygon` у `src/vision.js`, числа в config.
- [ ] **Step 4: Run** `node --test` → PASS.
- [ ] **Step 5: Продуктивність.** Скрипт у scratchpad: 1000 викликів `visibilityPolygon(realMap, p, 10, 360)` з 4 точок карти (спавн, центр, біля стіни, біля вікна). Поріг: середнє < 0,5 мс (бюджет кадру 16,7 мс). Якщо більше — зменшити `VISION_RAYS` до 240 і повторити. Цифру записати в `docs/diary.md`.
- [ ] **Step 6: Render** за рішеннями вище.
- [ ] **Step 7: Run** усі три перевірки → PASS.
- [ ] **Step 8: Скриншоти** (`?debug`, позиції через `__state()`): мисливець за стіною в межах 10 — не видно, віньєтка є; мисливець по той бік вікна — видно разом зі світлом; мисливець далі 10 — не видно; червоне світло обрізане стіною.
- [ ] **Step 9: Commit** `feat: survivor line-of-sight vision and hunter red light`.

---

### Task 2: Поранення — кров, стогін, «Залізна воля» (п. 3)

**Files:**
- Modify: `src/config.js`, `src/game.js`, `src/survivor.js`, `src/hunter.js`, `src/ui.js`, `src/render.js`
- Test: `tests/game.test.js`, `tests/hunter.test.js`, `tests/survivor.test.js`

**Interfaces:**
- Produces: `s.events: Array<{type: string, ...}>` — черга подій гри. `step` і `applyRunResult` лише дописують (`push`); вичерпує `main.js` (Task 4). У цій задачі: `{type: 'hit'}` (удар по гравцю), `{type: 'moan', quiet: boolean}`.
- Produces: `s.blood: Array<{x, y, t}>`; `s.lastBloodAt`, `s.nextMoanAt: number | null` у `createGame`.
- Produces: `hitSurvivor(s, now)` також ставить `s.lastHitAt = now` (для анімації в Task 5); `createSurvivor` — `lastHitAt: -Infinity`.
- Produces: `world.blood` (необов'язкове, за замовчуванням `[]`) у `updateHunter`; `createHunter` — `bloodT: -Infinity`.
- Config: `BLOOD_INTERVAL: 1`, `BLOOD_FADE: 20`, `MOAN_MIN: 3`, `MOAN_MAX: 5`, `MOAN_NOISE_RADIUS: 6`, `MOAN_NOISE_ERROR: 1`.

Правила:
- Кров: поки `survivor.hits === 1` і `now − lastBloodAt ≥ BLOOD_INTERVAL` (з `1e-9`) — крапля в позиції гравця. Щокроку прибирати краплі з `t ≤ now − BLOOD_FADE`. Render: крапля темнішає й прозорішає з віком (`1 − age / BLOOD_FADE`).
- Стогін: коли `hits === 1` і `nextMoanAt === null` → `nextMoanAt = now + MOAN_MIN + rng() * (MOAN_MAX − MOAN_MIN)`. На `now ≥ nextMoanAt`: подія `moan`; якщо перк не `ironWill` — `emitNoise(s, sv, MOAN_NOISE_ERROR, MOAN_NOISE_RADIUS, 'lastMoanNoiseAt')`; наступний відлік тим самим правилом. Коли `hits` повертається до 0 (лікування, Task 3) — `nextMoanAt = null`.
- Мисливець іде слідом лише в стані `search`: щотіку шукає найсвіжішу краплю з `t > max(h.lastSeenAt, h.bloodT)`, `dist ≤ VIEW_RANGE` і `hasLineOfSight` (360°, «чує запах», без конуса). Знайшов → `h.search.points = [drop]`, `lookUntil = null`, `until = now + SEARCH_TIME`, `h.bloodT = drop.t`. Побачив гравця — звичайна погоня.
- Перк: `["ironWill", "Залізна воля", "Поранений, ти стогнеш тихо: стогін не видає твого місця."]` третім у `PERKS`.

- [ ] **Step 1: Тести**

```js
// tests/game.test.js — мисливця вимкнути: g.hunter.recoverUntil = Infinity
test('injured survivor drops blood every second, drops fade after 20 s', () => {
  const g = mk(); g.hunter.recoverUntil = Infinity; g.survivor.hits = 1;
  for (let i = 0; i < 100; i++) step(g, idle, 0.05);   // 5 с
  assert.ok(g.blood.length >= 5 && g.blood.length <= 6);
  for (let i = 0; i < 600; i++) step(g, idle, 0.05);   // ще 30 с
  assert.ok(g.blood.every((b) => b.t > g.now - 20)); assert.ok(g.blood.length <= 21);
});
test('healthy survivor leaves no blood and never moans', () => { /* 10 с: blood 0, events без moan */ });
test('moan every 3–5 s with a radius-6 noise; ironWill moans quietly without noise', () => {
  const g = mk({ rng: () => 0.5 }); g.hunter.recoverUntil = Infinity; g.survivor.hits = 1;
  for (let i = 0; i < 250; i++) step(g, idle, 0.05);   // 12,5 с, інтервал 4 с
  assert.equal(g.events.filter((e) => e.type === 'moan').length, 3);
  assert.equal(g.noises.filter((n) => n.radius === 6).length, 3);
  const q = mk({ rng: () => 0.5, perk: 'ironWill' }); /* те саме */
  // 3 події moan з quiet === true; жодного шуму радіусом 6
});
test('a hit pushes a hit event and sets lastHitAt', () => { /* через наявний сценарій 'two hits -> lost' */ });
```

```js
// tests/hunter.test.js
test('search follows fresh blood, ignores blood older than the lost sight', () => {
  // L-подібний коридор; h.state = 'chase', lastSeen біля повороту, lastSeenAt = 0,
  // гравець далеко поза видимістю; world.blood: краплі t = 1..6 уздовж прихованої гілки + стара крапля t = -5 в іншій гілці.
  // run 12 с → dist(h, крапля t=6) < 1; бот жодного разу не підходив до старої краплі ближче за 2.
});
```

- [ ] **Step 2: Run** `node --test` → нові тести FAIL.
- [ ] **Step 3: Реалізувати** `game.js`, `survivor.js`, `hunter.js`, перк в `ui.js`, краплі в `render.js` (у кліпі бачення з Task 1).
- [ ] **Step 4: Run** усі три перевірки → PASS (наявні тести гри з пораненим гравцем можуть почути шум стогону — якщо котрийсь падає, вимкнути мисливця в ньому, а не правило).
- [ ] **Step 5: Ручна перевірка:** `__state().survivor.hits = 1`, побігати → слід крові, що згасає; вибір перка показує три кнопки й не вилазить за екран.
- [ ] **Step 6: Commit** `feat: injury — blood trail, moaning, Iron Will perk`.

---

### Task 3: Сундуки, аптечка, лікування (п. 4)

**Files:**
- Modify: `src/config.js`, `src/map.js`, `src/map-data.js`, `src/survivor.js`, `src/game.js`, `src/main.js`, `src/render.js`
- Test: `tests/map.test.js`, `tests/survivor.test.js`, `tests/game.test.js`

**Interfaces:**
- Produces: тайл `'C'` — сундук. Не твердий і прохідний (ні `isSolid`, ні `solidForMove`), не затуляє бачення. `parseMap` → `map.chests: [{ id: 'c0'…, x, y }]` у порядку читання.
- Produces: `s.chests = map.chests.map((c) => ({ ...c, opened: false }))` у `createGame`.
- Produces: survivor `item: null | 'medkit'`, `action: null | { kind: 'chest' | 'heal', chestId?: string, start: number }`.
- Produces: `updateAction(sv, input, chests, now) -> 'chest' | 'heal' | null` у `survivor.js` (повертає, що завершилося цього тіку). Викликається з `step` перед `updateSurvivor`.
- Produces: input отримує `interact: boolean` (E утримується) і `heal: boolean` (H утримується).
- Produces: події `{type: 'chest'}`, `{type: 'heal'}` у `s.events`.
- Config: `CHEST_TIME: 3`, `CHEST_REACH: 1.0`, `HEAL_TIME: 10`.

Правила `updateAction`:
- Переривання (`action = null`, прогрес утрачено): рух (`dx || dy`), `vault`, перелаз триває, клавішу відпущено, гравець вийшов за `CHEST_REACH`. Удар — у `hitSurvivor` (`action = null`).
- Почати `chest`: `interact`, `item === null`, найближчий закритий сундук у `CHEST_REACH`. Через `CHEST_TIME` → `opened = true`, `item = 'medkit'`.
- Почати `heal`: `heal`, `item === 'medkit'`, `hits === 1`. Через `HEAL_TIME` → `hits = 0`, `item = null`; `game.js` скидає `nextMoanAt = null` (кров і стогін припиняються).
- Інакше — нічого: з аптечкою в руках сундук не відкривається; неушкоджений не лікується, аптечку не витрачає.

Карта: 4 сундуки на клітинках `(17,3)`, `(30,3)`, `(17,28)`, `(30,28)` (зараз там `.`). Генератор біля гравця, як і раніше, відкриває редактор по `keydown` E; якщо генератора поруч немає — E додається в `keys` і працює як утримання.

HUD: рядок «Предмет: аптечка — тримай H, щоб лікуватися» / «Предмет: —»; біля сундука в межах досяжності — «Тримай E: відкрити»; над гравцем під час `action` — дуга прогресу `(now − start) / час`. Render: сундук закритий / відкритий (до Task 5 — два кольори).

- [ ] **Step 1: Тести**

```js
// tests/map.test.js — у 'real map is valid and fully reachable'
assert.ok(m.chests.length >= 3 && m.chests.length <= 4);
for (const c of m.chests) {
  assert.ok(findPath(m, m.survivorSpawn, c), c.id);
  for (const g of m.gens) assert.ok(Math.hypot(c.x - g.x, c.y - g.y) >= 6, `${c.id}-${g.id}`);
}
// 'parseMap finds objects': мала карта з 'C' → chests [{ id: 'c0', x, y }], isSolid false
```

```js
// tests/survivor.test.js — chests = [{ id: 'c0', x: 2.5, y: 1.5, opened: false }], гравець на (2.5, 1.5)
const hold = { dx: 0, dy: 0, walk: false, vault: false, interact: true, heal: false };
test('holding E for 3 s opens the chest and gives a medkit', () => {
  // кроки по 0.05 до 2.95 с → item null; на 3.0 с → updateAction повертає 'chest', item 'medkit', opened true
});
test('moving, releasing E or a hit resets chest progress', () => {
  // 2 с утримання, один тік з dx: 1 → action null; ще 2 с → item null (прогрес почався знову)
  // окремо: hitSurvivor посеред утримання → action null
});
test('a full hand or an opened chest does nothing', () => {
  // item 'medkit' + interact 5 с → chest не opened; opened: true + interact → item null
});
test('heal: 10 s standing with H heals and uses the medkit; no heal when unhurt', () => {
  // hits 1, item 'medkit', heal: true: 9.95 с → hits 1; 10 с → 'heal', hits 0, item null
  // hits 0 + heal 12 с → item 'medkit' лишився
  // рух на 5-й с → прогрес з нуля
});
```

```js
// tests/game.test.js
test('healing stops blood and moaning', () => { /* hits 1, item medkit, 10 с heal → events має 'heal'; далі 10 с — нових крапель і moan немає */ });
```

- [ ] **Step 2: Run** `node --test` → нові тести FAIL.
- [ ] **Step 3: Реалізувати** `map.js`, `map-data.js`, `survivor.js`, `game.js`, потім `main.js` (`interact`, `heal` у `readInput`; при відкритому редакторі обидва `false`) і `render.js`.
- [ ] **Step 4: Run** усі три перевірки → PASS.
- [ ] **Step 5: Ручна перевірка:** дійти до сундука, тримати E → аптечка в HUD; `__state().survivor.hits = 1`, тримати H 10 с → лікування; рушити посеред → прогрес скинуто.
- [ ] **Step 6: Commit** `feat: chests, medkits and healing`.

---

### Task 4: Звук — синтез Web Audio (п. 5)

**Files:**
- Create: `src/sound.js`, `src/synth.js`, `tests/sound.test.js`
- Modify: `src/config.js`, `src/game.js`, `src/main.js`, `index.html`, `src/render.js` (`PROX` → `CONFIG.TERROR_RADIUS`)

**Interfaces:**
- Consumes: `s.events` (Task 2, 3).
- Produces (`game.js`): ще дві події — `{type: 'vault'}` на старті будь-якого перелазу гравця (там, де зараз шум перелазу, але й для повільного), `{type: 'stage'}` у `applyRunResult` на кожен успішний етап (і на останній).
- Produces: `beatInterval(d: number) -> number | null` у `sound.js` — `null`, якщо `d > TERROR_RADIUS`; інакше `HEARTBEAT_FAST + (HEARTBEAT_SLOW − HEARTBEAT_FAST) * clamp((d − 2) / (TERROR_RADIUS − 2), 0, 1)` секунд.
- Produces: `createSound(synth: { play(name: string): void }) -> { tick(s): void, setMuted(b: boolean): void, muted(): boolean }`. `tick` вичерпує `s.events.splice(0)` і грає: `hit → 'hit'`, `moan → quiet ? 'moanQuiet' : 'moan'`, `vault → 'vault'`, `stage → 'stage'`, `chest → 'chest'`, `heal → 'heal'`; серцебиття `'heartbeat'` щоразу, як `s.now ≥ nextBeat` (`nextBeat = s.now + beatInterval(d)`), де `d` — відстань мисливця до гравця. Новий об'єкт стану (рестарт) скидає таймер. Вимкнено (`muted`) — події вичерпуються, нічого не грає.
- Produces: `createSynth() -> { unlock(): void, play(name: string): void }` у `synth.js`: `AudioContext` створюється в `unlock()` (ідемпотентно); до нього `play` — no-op. Кожен звук ≤ 0,6 с, генератори + огинаючі `GainNode`, головна гучність 0,5; шум — буфер білого шуму, створений один раз. `moanQuiet` — той самий стогін на 30 % гучності.
- Config: `TERROR_RADIUS: 16`, `HEARTBEAT_SLOW: 1.2`, `HEARTBEAT_FAST: 0.4`.
- `main.js`: `synth.unlock()` на першому `pointerdown` і першому `keydown` (`{ once: true }` на кожен); `sound.tick(state)` щокадру, поки `status === 'playing'`; перемикач — клавіша M і кнопка `#mute` в `index.html` (`aria-pressed`, текст «Звук: увімк.» / «Звук: вимк.»).

- [ ] **Step 1: Тести** (`tests/sound.test.js`, синтезатор-заглушка `{ play: (n) => played.push(n) }`, стан — `{ now, events, survivor: {x, y}, hunter: {x, y} }`)

```js
test('beatInterval: none beyond the terror radius, faster when closer', () => {
  assert.equal(beatInterval(16.1), null);
  assert.equal(beatInterval(16), 1.2); assert.equal(beatInterval(2), 0.4); assert.equal(beatInterval(0), 0.4);
  assert.ok(beatInterval(5) < beatInterval(12));
});
test('events map to sounds and are drained', () => {
  // events [hit, moan, moan quiet, vault, stage, chest, heal] → played [...назви], s.events.length === 0
});
test('heartbeat count follows distance', () => {
  // 4 с кроками 0.05: d = 2 → 10 ± 1 'heartbeat'; d = 20 → 0
});
test('muted plays nothing but still drains events', () => {});
test('a stage fixed between frames still sounds', () => {
  // справжня гра: applyRunResult(g, 'g0', ok); step(g, idle, 0.05); sound.tick(g) → played містить 'stage'
});
```

```js
// tests/game.test.js
test('vault and stage push events', () => { /* повільний перелаз → 'vault'; applyRunResult ok → 'stage' */ });
```

- [ ] **Step 2: Run** `node --test` → нові тести FAIL.
- [ ] **Step 3: Реалізувати** `sound.js`, події в `game.js`, `synth.js`, підключення в `main.js` і кнопку в `index.html`.
- [ ] **Step 4: Run** усі три перевірки → PASS.
- [ ] **Step 5: Ручна перевірка на слух** (автор): серцебиття частішає, коли мисливець підходить; стогін пораненого; удар, перелаз, етап, сундук, лікування; M і кнопка вимикають усе; консоль без попереджень autoplay до першого кліку.
- [ ] **Step 6: Commit** `feat: synthesized sound — heartbeat, moan, hit, vault, stage`.

---

### Task 5: Візуал (п. 6; замінює Task 7 плану раунду 2)

**Files:**
- Create: `docs/visual-direction.md`
- Modify: `src/render.js`, `index.html`, `src/ui.js` (лише класи/розмітка), `src/survivor.js` і `src/hunter.js` (лише поля для анімації), `src/main.js` (`view.reducedMotion`)

**Interfaces:**
- Consumes: `survivor.vault`, `hunter.vault {from, to, start, until}`, `hunter.lunge`, `hunter.dir`, `survivor.lastHitAt` (Task 2), `gen.stage/regressing`, `chests[].opened` (Task 3), `camera`, `visibilityPolygon` (Task 1).
- Produces: `survivor.dir: {x, y}` (оновлюється в `updateSurvivor` при русі, стартово `{x: 1, y: 0}`) і `stride: number` у гравця та мисливця — сума пройденої відстані (у `updateSurvivor` і `stepToward`) для похитування при ходьбі. Логіку руху не змінювати.
- `main.js` передає `view.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches`.

Рішення, що не залежать від стилю:
- Моделі персонажів — кодом: тіло + голова/«ніс» у бік `dir`; похитування `sin(stride * k)` лише коли `stride` змінюється; мисливець більший і темніший за гравця; лунж — витягнута форма вздовж `h.dir`; перелаз — легкий підскок за `k = (now − start) / (until − start)`.
- Поранення: спалах екрана 0,3 с від `lastHitAt` і бризки крові навколо гравця (кути з фіксованого набору, без `Math.random`). Поранений гравець має видиму відмінність (колір/пов'язка).
- Генератори: 3 мітки етапів, світіння полагодженого, червона пульсація під час регресу. Вікна: рама; закрите — забите дошками, червоне. Сундуки: закритий / відкритий. Вихід: зачинений / відчинений.
- Під `reducedMotion` — без пульсацій і похитувань, спалах удару замінюється рамкою.
- UI-стилі: завантаження, вибір перка (3 картки), редактор, вікторина, кінець гри, кнопка звуку — через CSS-змінні в `index.html`. Лише системні шрифти. Контраст тексту ≥ 4,5:1, видимий `:focus-visible`.

- [ ] **Step 1: Напрям стилю.** Викликати скіл `frontend-design:frontend-design` і записати напрям у `docs/visual-direction.md` (≤ 30 рядків): настрій одним реченням, палітра (6–8 токенів з hex, включно з тінню й червоним світлом), шрифтові стеки, мотив canvas (стіни, підлога, тінь, світло мисливця, кров, мисливець, гравець, генератор, вікно, сундук), мотив UI-панелей, що свідомо не робимо. Оригінальний стиль, без запозичень з конкретних ігор.
- [ ] **Step 2: Canvas** — `PALETTE` у `render.js` за напрямом; тайли, об'єкти, тінь і світло з Task 1.
- [ ] **Step 3: Моделі й анімації** за рішеннями вище.
- [ ] **Step 4: UI-стилі** в `index.html` (і класи в `ui.js`, якщо треба).
- [ ] **Step 5: Run** усі три перевірки → PASS.
- [ ] **Step 6: Скриншоти через chrome-devtools** (`?debug`; стан ставити через `__state()`, кадри крутити `step()` з консолі — див. Global Constraints): завантаження; вибір перка; гравець біля спавну з тінню за стінами; мисливець за 3 клітинки зі світлом на підлозі; гравець одразу після удару (спалах, кров); слід крові; генератор на етапах 0, 2, 3 і в регресі; закрите вікно; закритий і відкритий сундук; лікування з дугою прогресу; редактор з вікториною; екран кінця. Перевірити: текст читається, моделі показують напрям, консоль без помилок. Замір кадру (performance trace 5 с руху) — середній кадр < 16,7 мс. Показати скриншоти автору.
- [ ] **Step 7: Commit** `feat: visual pass — character models, animations, styled UI`.

---

## Неоднозначності, вирішені планом

- **Що видно поза баченням.** «Стіни й підлога видно завжди» розширено на всю статичну карту: генератори, вікна, вихід і сундуки теж лишаються під тінню (це пам'ять місцевості, а не сутності). У кліпі — лише мисливець, його світло, кров і шум.
- **Серцебиття й віньєтка** залежать від відстані до мисливця (радіус жаху 16 = колишній `PROX`), не від видимості.
- **Кров і мисливець.** Бот іде слідом лише в `search`, бачить краплі на 360° у `VIEW_RANGE` з прямою видимістю і бере лише краплі, новіші за момент втрати гравця; кожна нова крапля продовжує пошук на `SEARCH_TIME`. Кров капає й тоді, коли гравець стоїть.
- **Стогін.** Перший — через 3–5 с після поранення; «Залізна воля» лишає тихий звук, але прибирає шум.
- **Сундук** — прохідна клітинка `'C'`, не стіна: не ламає тести досяжності й не затуляє бачення. Завжди дає аптечку; з повними руками не відкривається.
- **Лікування** — лише пораненого, знімає поранення повністю (`hits = 0`), витрачає аптечку.
- **Черга подій** `s.events` не чиститься в `step`, бо `applyRunResult` приходить асинхронно між кадрами; вичерпує її `sound.tick`.
- **Перемикач звуку** — клавіша M і кнопка; стан не зберігається між перезавантаженнями.
