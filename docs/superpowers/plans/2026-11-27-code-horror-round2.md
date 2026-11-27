# Code Horror — плейтест 2: план реалізації

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Внести в гру всі 7 пунктів «Зміни після плейтесту 1»: баги, розумніший мисливець із лунжем, три види перелазу, генератори з 3 етапами й регресом, карта 48×32 з камерою, повний контент і візуальний стиль.

**Architecture:** Структура модулів v1 не змінюється: логіка (`map`, `survivor`, `hunter`, `game`, `windows`, `runner`) — чисті функції без DOM, тестуються в Node; `ui.js`, `render.js`, `main.js` — тонкий шар поверх. Нові числа — лише в `src/config.js`. Задачі 1–6 — механіки й контент, задача 7 — візуал поверх готових механік.

**Tech Stack:** HTML + JavaScript (ES modules), Canvas 2D, Pyodide 314.0.8 у module Web Worker, `node --test`, `py -X utf8`. Жодних залежностей.

**Spec:** `docs/superpowers/specs/2026-11-27-code-horror-design.md` — обов'язковий розділ «Зміни після плейтесту 1» (пп. 1–7); де він суперечить вищим розділам, діє він.

**Попередній план:** `docs/superpowers/plans/2026-11-27-code-horror-v1.md` (задачі 1–8 виконано; задача 9 «Контент» замінюється задачею 6 цього плану; задача 10 «Публікація» лишається там і в цей план не входить).

## Global Constraints

- Без нових залежностей, без збирача; структура модулів і файлів з v1 лишається. Нові файли — лише ті, що названі в задачах.
- Усі числа балансу й видимі гравцю ігрові параметри — в `src/config.js` (кольори палітри — константа в `render.js`).
- Стартові значення зі спеку (п. 2–4, 6), підкручуються плейтестом:
  - лунж: замах з відстані ≤ 2,5 при видимості; ривок 6,9 кл/с до 0,5 с; влучання, якщо в кінці ≤ 1,0; удар блокують лише стіни;
  - перелаз гравця: швидкий 0,5 с (біг, кут до нормалі вікна ≤ 30°, шум радіусом 12); середній 0,9 с (біг під іншим кутом, шум радіусом 12); повільний 1,5 с (ходьба або стоїть, тихо);
  - генератор: 3 етапи; регрес — мінус 1 етап кожні 20 с без дотику; ≤ 2 ударів на генератор; удари лише до відкриття виходу;
  - карта 48×32, 5 генераторів, для виходу треба 3, генератори рознесені ≥ 12 клітинок.
- Інтерфейс українською, ідентифікатори англійською.
- Після кожної задачі всі три перевірки зелені: `node --test`, `py -X utf8 tests/test_harness.py`, `py -X utf8 tools/check_tasks.py`.
- Коміт після кожної задачі (автор дозволив), трейлер `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Після кожної задачі — рядок у `docs/time-log.md` (план/факт, хв) і кілька речень у `docs/diary.md`.
- Ручні перевірки в браузері: сервер `py -m http.server 8000 --bind 127.0.0.1` з кореня, сторінка `http://127.0.0.1:8000/?debug`.

## Review Focus

1. Лунж біля рогу стіни: гравець за кутом на відстані ≤ 1,0 → промах, бо стіна блокує удар (тест у Task 2).
2. Мисливець ударив генератор, поки його редактор відкритий → регрес одразу зупиняється, код у редакторі не скидається (тест у Task 4).
3. На рівні немає жодної або лише одна задача → `pickTask` не падає і не повертає ту саму задачу, якщо є інша (тест у Task 4).
4. Мисливець б'є гравця посеред перелазу → удар влучає, бо гравець уже на клітинці вікна (тест у Task 3).
5. Гравець біля краю карти → камера не показує порожнечу за межами карти (тест у Task 5).

---

## Файли

```
src/config.js        нові числа: лунж, пошук, перелази, етапи, регрес, камера, світло
src/map.js           + canWalk(map, a, b, radius)
src/map-data.js      нова карта 48×32
src/hunter.js        лунж замість замаху, згладжений шлях, пряма погоня, пошук за точками
src/survivor.js      три види перелазу, плавний рух під час перелазу
src/game.js          шум не в стіні, етапи й регрес генераторів, шум перелазу
src/runner.js        busy(); без черги запусків
src/harness.py       BaseException
src/ui.js            вікторина з cancel/setLeft; editor.focus(); етап у заголовку
src/render.js        камера, етапи генераторів, світло, анімації
src/main.js          фокус після вікторини, блок повторного запуску, дебаг-хук
index.html           стилі UI (Task 7)
data/tasks.js, data/questions.js, tools/check_tasks.py   контент і його перевірка
docs/visual-direction.md                                 напрям стилю (Task 7)
tests/render.test.js                                     нове: камера
```

---

### Task 1: Баги (п. 1 + ревʼю milestone)

**Files:**
- Modify: `src/game.js` (`emitNoise`, `pickTask`, `breakGenerator`), `src/runner.js`, `src/harness.py`, `src/ui.js` (`showQuiz`, `createEditor`), `src/main.js`
- Test: `tests/game.test.js`, `tests/runner.test.js`, `tests/test_harness.py`

**Interfaces:**
- Produces: `pickTask(s, maxLevel, excludeId?) -> Task` — випадкова задача; ніколи не `excludeId`, якщо є інша відповідного рівня.
- Produces: `runner.run(code, task) -> Promise<RunResult | null>` — `null` одразу, якщо попередній запуск ще йде; `runner.busy() -> boolean`. Черга `queue` видаляється.
- Produces: `showQuiz(q) -> { done: Promise<boolean>, setLeft(sec: number): void, cancel(): void }` — без власного `setInterval`; `cancel()` прибирає оверлей, `done` тоді не резолвиться.
- Produces: `editor.focus(): void` (фокус у `#code`).
- Produces: у режимі `?debug` — `window.__state = () => state` (для ручних перевірок і скриншотів).

Що лагодимо і чого свідомо не чіпаємо:
- Must #1: шум у стіні → `emitNoise` пробує до `CONFIG.NOISE_TRIES = 10` точок, бере першу з `!isSolid`; якщо жодна — точна позиція `pos`.
- П. 1: після зламу — інша випадкова задача (`breakGenerator` передає `g.task.id` як `excludeId`).
- Must #2 / п. 1: після вікторини фокус повертається в редактор, якщо `openGen` ще відкритий.
- Should #5 / п. 1: оверлей вікторини закривається, коли матч скінчився, і при рестарті. Таймер вікторини береться з `state.quiz.until` (тоді заодно зникає Nice #9: прихована вкладка більше не з'їдає час). Кожен кадр `main.js`: якщо `state.quiz` відрізняється від показаного — `cancel()`; інакше `setLeft(Math.ceil(state.quiz.until - state.now))`.
- Should #4 / п. 1: повторний запуск під час виконання не стає в чергу (`runner.busy()`; кнопка вимкнена, у `#result` — «Запуск…»).
- Should #3: `onRun` у `try/catch`; відхилений `run()` → `applyRunResult` з `{ passed: 0, total, firstFail: null, error: 'Python недоступний', timeout: false }` (це провал, шумить).
- Nice #8: пробіл не робить `preventDefault`, якщо `e.target` — кнопка.
- Nice #11: `harness.py` ловить `BaseException` в обох місцях.
- Nice #12: у результаті «Вхід / Очікуване / Отримане» рядки виводяться як є, без `JSON.stringify`.
- Не чіпаємо: Nice #10 (текст помилки без перка лишається як підказка), #13 (CDN без integrity). «Мисливець стоїть під час замаху» лагодиться лунжем у Task 2.

- [ ] **Step 1: Тести логіки**

```js
// tests/game.test.js
test('noise never lands in a wall', () => {
  for (let seed = 0; seed < 300; seed++) {
    const g = mk({ perk: 'quietKeys', rng: mulberry32(seed) }); // похибка 8 від спавну зачіпає стіни й край карти
    applyRunResult(g, 'g0', bad);
    const n = g.noises[0];
    assert.ok(!isSolid(map, Math.floor(n.x), Math.floor(n.y)), `${seed}: ${n.x},${n.y}`);
  }
});
test('pickTask never repeats the excluded task when another exists', () => {
  const g = mk({ tasks: tasks.slice(0, 2) });
  for (let i = 0; i < 50; i++) assert.notEqual(pickTask(g, 1, 't0').id, 't0');
  const one = mk({ tasks: tasks.slice(0, 1) });
  assert.equal(pickTask(one, 1, 't0').id, 't0'); // більше нема з чого вибирати
});
```

```js
// tests/runner.test.js
test('second run while one is pending returns null and is not queued', async () => {
  const { workers, makeWorker } = fakeFactory(); // не відповідає → перший висить до тайм-ауту
  const r = createRunner({ makeWorker, timeoutMs: 50 });
  await r.ready;
  const p1 = r.run('a', task);
  assert.equal(r.busy(), true);
  assert.equal(await r.run('b', task), null);
  assert.equal(workers[0].sent.length, 1);
  assert.equal((await p1).timeout, true);
  assert.equal(r.busy(), false);
});
```

```python
# tests/test_harness.py
r = run_tests("raise SystemExit", "total", T)
assert r["passed"] == 0 and r["error"].startswith("SystemExit")
r = run_tests("def total(xs):\n    exit()\n", "total", T)
assert r["passed"] == 0 and r["first_fail"]["actual"].startswith("SystemExit")
```

- [ ] **Step 2: Run** `node --test` і `py -X utf8 tests/test_harness.py` → нові тести FAIL.
- [ ] **Step 3: Реалізувати** логіку (`game.js`, `runner.js`, `harness.py`) і DOM-шар (`ui.js`, `main.js`) за списком вище. `isSolid` імпортується в `game.js` з `map.js`. Тест `'pickTask repeats when pool exhausted'` лишається зеленим.
- [ ] **Step 4: Run** усі три перевірки → PASS (45 тестів у Node).
- [ ] **Step 5: Ручна перевірка в браузері** (заміна тесту DOM-шару, Should #7): відкрити редактор → дочекатися вікторини (у консолі: `__state().quiz = { question: __state().questions[0], until: __state().now + 8 }`) → відповісти → одразу друкувати: символи йдуть у редактор, Esc закриває; швидко двічі клікнути «Запустити» з `while True: pass` → один тайм-аут, кнопка вимкнена до результату; програти з відкритою вікториною → оверлей зник; «Грати знову» → вікторини немає.
- [ ] **Step 6: Commit** `fix: playtest round 2 bugs and review findings`.

---

### Task 2: Мисливець — лунж, згладжений шлях, пряма погоня, пошук (п. 2)

**Files:**
- Modify: `src/config.js`, `src/map.js`, `src/hunter.js`
- Test: `tests/map.test.js`, `tests/hunter.test.js`

**Interfaces:**
- Consumes: `findPath`, `hasLineOfSight`, `moveWithCollision` з `map.js`.
- Produces: `canWalk(map, a, b, radius) -> boolean` у `map.js` — відрізок `a→b` проходить коло радіуса `radius` без зіткнень (`W` блокує, як у `moveWithCollision`); вибірка кожні 0,1 клітинки через наявну `hits`.
- Produces: поля мисливця `lunge: null | { until: number }` (замість `windup`), `lastSeenDir: {x, y} | null`, `search: null | { points: {x, y}[], until: number, lookUntil: number | null }`. Події без змін: `hit | miss | break`.
- Config: `LUNGE_RANGE: 2.5`, `LUNGE_SPEED: 6.9`, `LUNGE_TIME: 0.5`, `ATTACK_HIT_RANGE: 1.0`; видалити `ATTACK_RANGE`, `ATTACK_WINDUP`. `PATH_LOOKAHEAD: 8`, `SEARCH_AHEAD: 4`, `SEARCH_COVER_RADIUS: 6`, `SEARCH_COVERS: 2`, `SEARCH_LOOK: 1.5`, `SEARCH_TIME: 12`.

Поведінка:
- **Лунж:** у `chase`, якщо `sees && dist ≤ LUNGE_RANGE` і не відновлюється → `lunge = { until: now + LUNGE_TIME }`. Кожен тік лунжу: рух `moveWithCollision` до поточної позиції гравця зі швидкістю `LUNGE_SPEED`. Лунж закінчується, щойно `dist ≤ ATTACK_HIT_RANGE && hasLineOfSight(map, h, s)` (подія `hit`), або коли `now ≥ until` (`hit` за тієї ж умови, інакше `miss`). Після — `HIT_RECOVERY` / `MISS_RECOVERY` як раніше. `hasLineOfSight` не вважає `W` твердим, тому удар проходить крізь вікно; стіна блокує.
- **Згладжування:** в `advance` після `findPath` ціль — найдальша з перших `PATH_LOOKAHEAD` точок шляху (до першої клітинки `W`), до якої `canWalk(map, h, p, ENTITY_RADIUS)`. Підрівнювання до смуги («line up with the lane») видаляється — `canWalk` з радіусом не дає зрізати кут. Логіка перелазу, коли `path[0]` — вікно, без змін.
- **Пряма погоня:** якщо `sees && canWalk(map, h, s, ENTITY_RADIUS)` — рух прямо до гравця без `findPath`.
- **`lastSeenDir`:** коли бот бачить гравця і той змістився від попереднього `lastSeen` більше ніж на 0,01 — нормований вектор зсуву.
- **Пошук:** при втраті (`CHASE_LOSE_TIME`) `search = { points, until: now + SEARCH_TIME, lookUntil: null }`, де `points` = `[lastSeen, ahead, ...covers]`:
  - `ahead` — найдальша точка на промені `lastSeen + t·lastSeenDir`, `t ≤ SEARCH_AHEAD`, крок 0,5, поки `canWalk(map, lastSeen, p, ENTITY_RADIUS)`; пропускається, якщо `lastSeenDir === null`;
  - `covers` — центри прохідних клітинок у радіусі `SEARCH_COVER_RADIUS` від `lastSeen`, яких не видно з `lastSeen` (`!hasLineOfSight`), відсортовані за відстанню до `ahead` (або `lastSeen`), перші `SEARCH_COVERS` досяжних.
  - Бот іде до `points[0]`, стоїть `SEARCH_LOOK`, бере наступну; недосяжну точку пропускає. Порожня черга або `now ≥ until` → `patrol`. Помітив гравця → `chase`. Старий `wander` видаляється.

- [ ] **Step 1: Тести**

```js
// tests/map.test.js
test('canWalk: open, wall, window, corner', () => {
  const m = parseMap(['#######', '#.....#', '#..#..#', '#..W..#', '#######']);
  assert.equal(canWalk(m, { x: 1.5, y: 1.5 }, { x: 5.5, y: 1.5 }, 0.3), true);
  assert.equal(canWalk(m, { x: 2.5, y: 2.5 }, { x: 4.5, y: 2.5 }, 0.3), false); // стіна
  assert.equal(canWalk(m, { x: 2.5, y: 3.5 }, { x: 4.5, y: 3.5 }, 0.3), false); // вікно
  assert.equal(canWalk(m, { x: 2.5, y: 1.5 }, { x: 4.5, y: 2.7 }, 0.3), false); // зрізає кут стіни
});
```

```js
// tests/hunter.test.js — замінює тест 'attack: hit after windup...'
test('lunge: moves during the attack and hits a standing survivor', () => {
  const { h, world } = mk(hall, 1.5, 1.5, 3.7, 1.5);           // 2,2 < 2,5
  const { ev } = run(h, world, 0, 0.6);
  const hit = ev.find((e) => e.type === 'hit');
  assert.ok(hit && hit.at <= CONFIG.LUNGE_TIME + 0.05);
  assert.ok(h.x > 2.5);                                         // не стояв на місці
  assert.ok(h.recoverUntil - hit.at > 2.6 && h.recoverUntil - hit.at < 2.8);
});
test('lunge: hasted survivor fleeing from 2.4 is missed', () => {
  const { h, world } = mk(hall, 1.5, 1.5, 3.9, 1.5);
  const v = CONFIG.SURVIVOR_SPEED * CONFIG.HASTE_MULT;        // 6,6: запас від дискретизації тіків
  const { ev } = run(h, world, 0, 0.6, 0.05, () => { world.survivor.x += v * 0.05; });
  assert.ok(ev.some((e) => e.type === 'miss')); assert.ok(!ev.some((e) => e.type === 'hit'));
});
test('lunge: hits through a window, not through a wall corner', () => {
  // гравець на клітинці вікна (посеред перелазу), бот поруч → hit
  // гравець за рогом стіни на відстані ≤ 1,0, без прямої видимості → не hit
});
test('direct chase: straight line to a visible survivor', () => {
  // кімната 10×6 без перешкод; бот (1.5,1.5) дивиться на гравця (6.5,4.5)
  // після одного тіку зсув бота паралельний (5,3) з точністю 0,01
});
test('smoothed path reaches a target around a corner in time', () => {
  // L-коридор шириною 2, шум у кінці; бот доходить ≤ (довжина BFS-шляху / HUNTER_SPEED + 1) с
});
test('search: last seen point, then ~4 tiles ahead, then a hidden tile, then patrol', () => {
  // гравця бачили двічі, рухався +x; зник. Перевірити по черзі:
  // бот у межах 0,3 від lastSeen; потім у межах 1,0 від lastSeen + SEARCH_AHEAD·(1,0);
  // потім хоча б один тік на клітинці без hasLineOfSight від lastSeen; state === 'patrol' не пізніше SEARCH_TIME + 0,1 с після початку пошуку
});
```

  Оновити тест `'sees player -> chase; loses 8 s -> search; 6 s more -> patrol'`: після `search` бот повертається в `patrol` не пізніше `SEARCH_TIME` с. Тест `'two hits -> lost'` у `game.test.js` має лишитися зеленим без змін.
- [ ] **Step 2: Run** `node --test` → нові тести FAIL.
- [ ] **Step 3: Реалізувати** `canWalk` у `map.js` і поведінку в `hunter.js`.
- [ ] **Step 4: Run** усі три перевірки → PASS.
- [ ] **Step 5: Commit** `feat: hunter lunge, smoothed paths, direct chase, smarter search`.

---

### Task 3: Три види перелазу гравця (п. 3)

**Files:**
- Modify: `src/config.js`, `src/survivor.js`, `src/game.js`
- Test: `tests/survivor.test.js`, `tests/game.test.js`

**Interfaces:**
- Consumes: `emitNoise` з Task 1.
- Produces: `survivor.vault = { from: {x, y}, to: {x, y}, start: number, until: number, key: string, kind: 'fast' | 'medium' | 'slow' }`.
  Під час перелазу `s.x, s.y` лінійно йдуть від `from` до `to` за час перелазу (посередині гравець на клітинці вікна — це робить удар крізь вікно з Task 2 реальним і дає анімацію для Task 7).
- Produces: `emitNoise(s, pos, errorRadius, hearRadius = Infinity, clock = hearRadius === Infinity ? 'lastNoiseAt' : 'lastRunNoiseAt')` — шум перелазу має свій годинник `'lastVaultNoiseAt'`, щоб шум бігу його не глушив; `createGame` ініціалізує `lastVaultNoiseAt: -Infinity`.
- Config: `VAULT_TIME_SURVIVOR` перейменувати на `VAULT_TIME_FAST: 0.5`; додати `VAULT_TIME_MEDIUM: 0.9`, `VAULT_TIME_SLOW: 1.5`, `VAULT_FAST_ANGLE_DEG: 30`, `VAULT_NOISE_RADIUS: 12`, `VAULT_NOISE_ERROR: 1`.

Правило виду (у `startVault`, за вводом того ж тіку): біг = `len(dx, dy) > 0 && !walk`. Нормаль вікна — нормований `to − from`. Біг і `dot(напрямок вводу, нормаль) ≥ cos 30°` → `fast`; біг під іншим кутом → `medium`; ходьба або стоїть → `slow`. У `game.step`: якщо `sv.vault?.start === s.now` і `kind !== 'slow'` → `emitNoise(s, sv, VAULT_NOISE_ERROR, VAULT_NOISE_RADIUS, 'lastVaultNoiseAt')`.

- [ ] **Step 1: Тести**

```js
// tests/survivor.test.js
test('vault kinds: fast / medium / slow durations', () => {
  const cases = [
    [{ dx: 0, dy: 1 }, 'fast', 0.5],               // біг прямо у вікно
    [{ dx: 1, dy: 1 }, 'medium', 0.9],             // біг під 45°
    [{ dx: 0, dy: 1, walk: true }, 'slow', 1.5],   // ходьба
    [{ dx: 0, dy: 0 }, 'slow', 1.5],               // стоїть
  ];
  for (const [inp, kind, secs] of cases) {
    const s = createSurvivor({ x: 2.5, y: 1.7 });
    updateSurvivor(s, { ...inp, vault: true }, vmap, createWindowState(), 0, 0.05);
    assert.equal(s.vault.kind, kind);
    near(s.vault.until - s.vault.start, secs, 1e-9);
  }
});
test('mid-vault the survivor is on the window tile', () => {
  // повільний перелаз; через 0,75 с Math.floor(s.y) === 2 (рядок вікна у vmap)
});
```

  Оновити наявні тести: `'vault takes 0.5s and moves to other side'` — запускати бігом прямо у вікно (`{dx: 0, dy: 1, vault: true}`), очікувати 0,5 с; `'locked window refuses vault'` і `'survivor pressed against the wall can vault'` — лише `assert.ok(s.vault)`, тривалість не перевіряють.

```js
// tests/game.test.js — маленька карта з вікном: parseMap(['#######', '#S...G#', '###W###', '#H...E#', '#######'])
test('fast and medium vaults make a radius-12 noise, slow is silent, running noise does not mute it', () => {
  // біг у вікно → рівно один шум radius 12 у тік старту; ходьба → 0 шумів з radius 12;
  // біг 0,3 с перед перелазом (є шум бігу radius 8) → шум перелазу все одно є
});
```

- [ ] **Step 2: Run** `node --test` → нові тести FAIL.
- [ ] **Step 3: Реалізувати** у `survivor.js` і `game.js`. `recordSurvivorVault` — як і раніше, у кінці перелазу.
- [ ] **Step 4: Run** усі три перевірки → PASS.
- [ ] **Step 5: Commit** `feat: fast, medium and slow vaults with noise`.

---

### Task 4: Генератори — 3 етапи, випадкові задачі, регрес (п. 4)

**Files:**
- Modify: `src/config.js`, `src/game.js`, `src/hunter.js`, `src/main.js`, `src/ui.js`, `src/render.js`
- Test: `tests/game.test.js`, `tests/hunter.test.js`

**Interfaces:**
- Consumes: `pickTask(s, level, excludeId)` з Task 1 (семантика другого параметра змінюється, див. нижче).
- Produces: генератор `{ id, x, y, stage: 0..GEN_STAGES, fixed: boolean, task, code, breaks, regressing: boolean, regressAt: number, failedOnce, runLockedUntil }`; `fixed === (stage === GEN_STAGES)`.
- Produces: `pickTask(s, level, excludeId?)` — рівень етапу `level = stage + 1` (етап 1 → рівень 1, етап 3 → рівень 3). Кандидати: задачі цього рівня (якщо рівень порожній — усі задачі); серед них спершу невикористані, потім будь-які, крім `excludeId`; якщо інших немає — `excludeId`.
- Produces: `applyRunResult` на успіх: `stage++`; якщо `stage < GEN_STAGES` — нова задача `pickTask(s, stage + 1, old.id)`, `code = task.buggy`; якщо `stage === GEN_STAGES` — `fixed = true`, перевірка виходу. Провал — як раніше.
- Produces: `breakGenerator(s, genId)` — no-op, якщо `exitOpen`, `stage` не 1–2, `regressing` або `breaks ≥ MAX_BREAKS`; інакше `regressing = true`, `breaks++`, `regressAt = s.now + REGRESS_INTERVAL`. Удар сам етап не знімає — першу втрату дає перший відлік регресу (див. «Неоднозначності»).
- Produces: у `step`: якщо `input.editorGenId === g.id` → `regressing = false` («дотик»); інакше для `regressing && s.now ≥ regressAt`: `stage--`, нова задача рівня `stage + 1` (крім поточної), `code = task.buggy`, `regressAt += REGRESS_INTERVAL`; на `stage === 0` → `regressing = false`.
- Produces (`hunter.js`): `knownFixed` перейменувати на `knownGens` — бот додає генератор, коли бачить його з `stage ≥ 1`. `canBreak = g && g.stage >= 1 && g.stage < GEN_STAGES && !g.regressing && g.breaks < MAX_BREAKS && !exitOpen && h.knownGens.has(g.id)`.
- Config: `GEN_STAGES: 3`, `REGRESS_INTERVAL: 20`.
- UI: заголовок редактора — `«<назва задачі> · етап k/3»` (`k = stage + 1`). `main.js` замість `seenBreaks` пам'ятає показану задачу: `if (openGen.task !== shownTask) editor.open(openGen)`; після успішного етапу `onRun` сам відкриває нову задачу і показує «Етап k з 3 полагоджено». Генератор біля гравця відкривається, лише якщо `!fixed` (як було).
- Render: під генератором 3 мітки етапів (заповнені = пройдені); `regressing` — мітки червоні; точки ударів лишаються. HUD «Генератори: n/3» рахує `fixed`.

- [ ] **Step 1: Тести** (переписати `'start: …'` і `'break: …'`, решта лишається)

```js
// tests/game.test.js; фікстуру tasks змінити на 9 задач: по 3 рівнів 1, 2, 3.
// У тестах зі step() на 20+ с вимкнути мисливця: g.hunter.recoverUntil = Infinity (інакше спіймає і step зупиниться).
test('start: every gen at stage 0 with a level-1 task', () => {
  const g = mk();
  assert.ok(g.gens.every((x) => x.stage === 0 && x.task.level === 1 && !x.regressing));
});
test('three successes: stage 1 → 2 → 3, levels 2 and 3, fixed only at 3', () => {
  const g = mk(); const gen = g.gens[0];
  applyRunResult(g, 'g0', ok); assert.equal(gen.stage, 1); assert.equal(gen.task.level, 2); assert.equal(gen.fixed, false);
  assert.equal(gen.code, gen.task.buggy);
  applyRunResult(g, 'g0', ok); assert.equal(gen.task.level, 3);
  applyRunResult(g, 'g0', ok); assert.equal(gen.stage, 3); assert.equal(gen.fixed, true);
  assert.equal(g.noises.length, 0);
});
test('break: only stage 1–2, starts regress, loses a stage every 20 s down to 0', () => {
  const g = mk(); const gen = g.gens[0];
  breakGenerator(g, 'g0'); assert.equal(gen.regressing, false);          // stage 0
  applyRunResult(g, 'g0', ok); applyRunResult(g, 'g0', ok);              // stage 2
  breakGenerator(g, 'g0'); assert.equal(gen.regressing, true); assert.equal(gen.breaks, 1); assert.equal(gen.stage, 2);
  breakGenerator(g, 'g0'); assert.equal(gen.breaks, 1);                  // під час регресу — ні
  const t = gen.task;
  for (let i = 0; i < 400; i++) step(g, idle, 0.05);                     // 20 с
  assert.equal(gen.stage, 1); assert.notEqual(gen.task, t); assert.equal(gen.code, gen.task.buggy);
  for (let i = 0; i < 400; i++) step(g, idle, 0.05);
  assert.equal(gen.stage, 0); assert.equal(gen.regressing, false);
});
test('opening the editor stops regress and keeps the code', () => {
  const g = mk(); const gen = g.gens[0];
  applyRunResult(g, 'g0', ok); breakGenerator(g, 'g0'); gen.code = 'edited';
  step(g, { ...idle, editorGenId: 'g0' }, 0.05);
  assert.equal(gen.regressing, false);
  for (let i = 0; i < 500; i++) step(g, idle, 0.05);
  assert.equal(gen.stage, 1); assert.equal(gen.code, 'edited');
});
test('fixed gen and open exit are never broken; max 2 breaks', () => {
  // stage 3 → breakGenerator no-op; exitOpen → no-op; після двох ударів третій — no-op
});
test('pickTask: empty level falls back to any task, single task never crashes', () => {
  const g = mk({ tasks: tasks.filter((t) => t.level === 1) });
  assert.ok(pickTask(g, 3));
  const one = mk({ tasks: tasks.slice(0, 1) });
  assert.equal(pickTask(one, 2, tasks[0].id).id, tasks[0].id);
});
```

```js
// tests/hunter.test.js — оновити 'breaking: …': фікстура gens {id, x, y, stage, fixed, breaks, regressing}
// break є лише для stage 1–2; немає для stage 0, stage 3, regressing, breaks 2, exitOpen
```

- [ ] **Step 2: Run** `node --test` → нові тести FAIL.
- [ ] **Step 3: Реалізувати** `game.js`, `hunter.js`, потім `main.js`, `ui.js`, `render.js`.
- [ ] **Step 4: Run** усі три перевірки → PASS.
- [ ] **Step 5: Ручна перевірка:** полагодити етап → редактор показує наступну задачу і «етап 2/3»; у консолі `__state().gens[0].stage = 1; __state().gens[0].regressing = true; __state().gens[0].regressAt = __state().now + 1` → за 1 с мітка етапу гасне; відкрити редактор цього генератора → регрес стоп.
- [ ] **Step 6: Commit** `feat: three-stage generators with regression`.

---

### Task 5: Карта 48×32, 5 генераторів, камера (п. 6)

**Files:**
- Modify: `src/map-data.js`, `src/config.js`, `src/game.js` (прибрати `slice(0, 4)`), `src/render.js`
- Create: `tests/render.test.js`
- Test: `tests/map.test.js`, `tests/game.test.js`

**Interfaces:**
- Produces: `camera(sv, map, viewW, viewH) -> { x, y }` у `render.js` — лівий верхній кут видимої області в клітинках: центр на гравці, затиснутий у `[0, map.w − viewW]` × `[0, map.h − viewH]`; якщо карта менша за вікно — центрована (від'ємний зсув). `render` малює з `T = CONFIG.TILE_PX`, `viewW = canvas.width / T`.
- Config: `TILE_PX: 40` (canvas 960×640 → видно 24×16 клітинок).
- `createGame` бере всі `map.gens`; `GENS_REQUIRED` лишається 3.

Вимоги до карти: 48×32; 5 `G`, попарна відстань центрів ≥ 12; ≥ 12 вікон, кожне між двома прохідними клітинками по одній осі й двома стінами по іншій; кілька петель (стіна-острів з вікном, яку можна оббігти); `S` і `H` на відстані ≥ 20; вихід `E` далі ≥ 15 від `S`. Усі прохідні клітинки досяжні (наявний тест).

- [ ] **Step 1: Тести**

```js
// tests/map.test.js — замінює перевірки розмірів у 'real map is valid and fully reachable'
assert.equal(m.w, 48); assert.equal(m.h, 32);
assert.equal(m.gens.length, 5);
for (const a of m.gens) for (const b of m.gens) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 12, `${a.id}-${b.id}`);
assert.ok(m.windows.length >= 12);
for (const w of m.windows) { /* (floor ліво й право, стіна вгорі й внизу) або навпаки */ }
assert.ok(Math.hypot(m.survivorSpawn.x - m.hunterSpawn.x, m.survivorSpawn.y - m.hunterSpawn.y) >= 20);
```

```js
// tests/render.test.js
test('camera centres on the survivor and clamps at map edges', () => {
  const map = { w: 48, h: 32 };
  assert.deepEqual(camera({ x: 24, y: 16 }, map, 24, 16), { x: 12, y: 8 });
  assert.deepEqual(camera({ x: 1, y: 1 }, map, 24, 16), { x: 0, y: 0 });
  assert.deepEqual(camera({ x: 47, y: 31 }, map, 24, 16), { x: 24, y: 16 });
  assert.deepEqual(camera({ x: 3, y: 3 }, { w: 10, h: 8 }, 24, 16), { x: -7, y: -4 });
});
```

  `game.test.js`: `'start'` — 5 генераторів; у `'running emits noise once per second'` поставити мисливця на прохідну клітинку далеко від спавну гравця на новій карті.
- [ ] **Step 2: Run** `node --test` → FAIL.
- [ ] **Step 3: Намалювати карту** в `map-data.js`, додати `camera` і перевести `render` на зсув камери (віньєтка близькості мисливця — від екранної позиції гравця).
- [ ] **Step 4: Run** усі три перевірки → PASS.
- [ ] **Step 5: Продуктивність BFS** (у v1 відкладено як «нормально на 32×20»). Скрипт у scratchpad: 3000 тіків `updateHunter` на новій карті (бот у `search`/`investigate` з ціллю в протилежному куті, плюс `patrol`), `performance.now()` до/після. Поріг: середнє < 0,5 мс на тік. Якщо більше — у `advance` перераховувати шлях лише коли змінилася клітинка цілі або минуло `PATH_REPLAN: 0.2` с (додати в config), і повторити замір. Записати цифру в `docs/diary.md`.
- [ ] **Step 6: Скриншот** `http://127.0.0.1:8000/?debug` біля краю карти: камера не виходить за межі, генератори й вікна видно.
- [ ] **Step 7: Commit** `feat: 48x32 map with five generators and a following camera`.

---

### Task 6: Контент — ≥ 20 задач і ~20 питань (п. 5; замінює Task 9 плану v1)

**Files:**
- Modify: `data/tasks.js`, `data/questions.js`, `tools/check_tasks.py`

**Interfaces:**
- Consumes: формат задачі з плану v1 (Task 1): `{ id, title, description, fnName, buggy, solution, tests: [{args, expected}], level }`; рівень = етап генератора (Task 4).
- Produces: `data/questions.js` у тому ж JSON-у-JS вигляді, що й `tasks.js` (`export const QUESTIONS = [...];`, подвійні лапки), щоб `check_tasks.py` читав його через `json.loads`. Формат питання без змін: `{ id, code, prompt, options: string[], answer: number }`.

Правила контенту (з Task 9 плану v1, уточнені):
- Задач ≥ 21: по 7 на рівень (5 генераторів беруть по одній задачі рівня, решта — на регрес і повтори).
- Рівень 1: один очевидний баг у 3–5 рядках (межа `range`, `>` замість `>=`, не той індекс). Рівень 2: цикл зі списком/рядком/словником, 5–8 рядків. Рівень 3: два місця взаємодіють або баг тонкий (ранній `return` у циклі, `//` проти `/`, зміна списку під час обходу, накопичувач не скинуто), 8–12 рядків.
- Теми — цикли, індекси, умови, рядки, списки, словники, функції; у кожної задачі ≥ 3 тести, серед них крайні (порожній список, нуль, один елемент). Опис українською, каже, що функція має робити, але не де баг. Тексти — у межах першого курсу.
- Питання ≥ 20: «що виведе цей код?», 3–4 варіанти, без однакових варіантів; якщо код падає — правильний варіант `"Помилка"`.

- [ ] **Step 1: Розширити `tools/check_tasks.py`:** `len(tasks) >= 20`; кожен рівень 1–3 має ≥ 6 задач; питання: `len >= 20`, `id` унікальні, варіанти унікальні, `0 <= answer < len(options)`, `code` виконується з перехопленим `print` (`contextlib.redirect_stdout`) — `stdout.strip() == options[answer]`, а виняток збігається лише з `"Помилка"`. Останній рядок виводу: `N tasks ok, M questions ok`.
- [ ] **Step 2: Run** `py -X utf8 tools/check_tasks.py` → FAIL (2 задачі, 2 питання).
- [ ] **Step 3: Написати задачі й питання**; конвертувати наявні 2 питання в JSON-вигляд.
- [ ] **Step 4: Run** `py -X utf8 tools/check_tasks.py` → `21 tasks ok, 20 questions ok` (або більше); `node --test` → PASS.
- [ ] **Step 5: Показати автору список** (id, рівень, назва, суть бага одним рядком) для оцінки складності; виправити за відгуком.
- [ ] **Step 6: Commit** `content: 21 tasks across three levels and 20 questions`.

---

### Task 7: Візуал (п. 7)

**Files:**
- Create: `docs/visual-direction.md`
- Modify: `src/render.js`, `src/config.js`, `index.html`, `src/ui.js` (лише класи/розмітка), `src/hunter.js` і `src/survivor.js` (лише поля для анімації: див. нижче)

**Interfaces:**
- Consumes: `survivor.vault` (Task 3), `hunter.lunge` (Task 2), `gen.stage/regressing` (Task 4), `camera` (Task 5).
- Produces: `hunter.vault` отримує `from` і `start` (для плавного малювання перелазу мисливця; логіка телепорту в кінці не змінюється); `survivor.lastHitAt` (ставить `hitSurvivor`).
- Config: `LIGHT_RADIUS: 6`, `TERROR_RADIUS: 16` (замінює локальну `PROX` у `render.js`).

Рішення, що не залежать від стилю:
- Темрява — лише атмосфера, не туман війни (туман у спеку — не-ціль): підлога й стіни поза `LIGHT_RADIUS` від гравця притемнені градієнтом, але мисливець, генератори, вікна й вихід малюються поверх темряви й видимі завжди.
- Ефект близькості мисливця в межах `TERROR_RADIUS`: віньєтка пульсує, частота росте з наближенням. Під `prefers-reduced-motion: reduce` — віньєтка без пульсації (`main.js` передає `view.reducedMotion` з `matchMedia`).
- Анімації: крок (похитування від пройденої відстані), лунж (витягнута форма/слід уздовж `h.dir`), перелаз (позиція вже плавна в гравця, у мисливця — `lerp(from, to)` для малювання), спалах удару 0,3 с від `lastHitAt`.
- Генератори: 3 мітки етапів, світіння полагодженого, червона пульсація під час регресу. Вікна: рама; закрите — забите дошками, червоне.
- UI-стилі: екран завантаження, вибір перка, редактор, вікторина, кінець гри — через CSS-змінні в `index.html`. Лише системні шрифти (без вебшрифтів — це була б нова залежність). Контраст тексту ≥ 4,5:1, видимий `:focus-visible`.

- [ ] **Step 1: Напрям стилю.** Викликати скіл `frontend-design:frontend-design` і записати напрям у `docs/visual-direction.md` (≤ 30 рядків): настрій одним реченням, палітра (6–8 токенів з hex), шрифтові стеки, мотив для canvas (як виглядають стіни, підлога, світло, мисливець, гравець, генератор, вікно), мотив для UI-панелей, що з цього свідомо не робимо. Оригінальний стиль, без запозичень з конкретних ігор (анти-ціль спеку).
- [ ] **Step 2: Canvas** — темрява/світло, генератори, вікна, вихід за напрямом; палітра — константа `PALETTE` у `render.js`.
- [ ] **Step 3: Анімації й ефект близькості** за рішеннями вище.
- [ ] **Step 4: UI-стилі** в `index.html` (і класи в `ui.js`, якщо треба); `#result` і вікторина лишаються читабельними.
- [ ] **Step 5: Run** усі три перевірки → PASS (рендер-логіка, крім `camera`, тестами не покривається).
- [ ] **Step 6: Скриншоти через chrome-devtools** (`http://127.0.0.1:8000/?debug`, стан підставляти через `__state()`): екран завантаження; вибір перка; гравець біля спавну (видно світло й темряву); мисливець за 3 клітинки (віньєтка); генератор на етапі 0, 2, 3 і під час регресу; закрите вікно; відкритий редактор з вікториною; екран кінця. Перевірити: нічого важливого не сховано темрявою, текст читається, консоль без помилок. Показати скриншоти автору.
- [ ] **Step 7: Commit** `feat: visual pass — lighting, animations, styled UI`.

---

## Неоднозначності, вирішені планом

- **Удар по генератору:** спек каже «удар запускає регрес», але не каже, чи удар сам знімає етап. План: не знімає, перша втрата — через `REGRESS_INTERVAL` (20 с). Якщо в плейтесті удар здаватиметься беззубим — додати миттєву втрату одного етапу в `breakGenerator`.
- **«Удар проходить крізь вікна»:** вікно завтовшки в клітинку, тож між гравцем і мисливцем по різні боки завжди ≥ 1,6 > 1,0. Удар крізь вікно стає можливим, бо під час перелазу гравець плавно проходить через клітинку вікна (Task 3); перевірка влучання — `hasLineOfSight`, де вікно не блокує.
- **Діагональний рух:** окремий 8-напрямний BFS не потрібен — згладжування 4-напрямного шляху через `canWalk` дає рух під будь-яким кутом.
- **Рівні задач:** етап k генератора бере задачу рівня k (1–3); тому «перший генератор найлегший» з v1 замінюється на «перший етап кожного генератора найлегший».
- **Темрява** — атмосфера, а не туман війни (той лишається не-ціллю).
