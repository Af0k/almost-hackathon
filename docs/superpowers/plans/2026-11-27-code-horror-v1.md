# Code Horror v1 — план реалізації

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Браузерна 2D-гра: виживальник лагодить 4 генератори (треба 3), виправляючи баги в Python-коді, поки бот-мисливець полює на нього.

**Architecture:** Чисті ES-модулі без фреймворків. Логіка гри (карта, рух, вікна, бот, правила) — чисті функції без DOM, тестуються в Node. Python-код гравця виконує Pyodide у Web Worker; той самий `harness.py` перевіряє тести і в браузері, і в скрипті самоперевірки задач. DOM (редактор, вікна вибору) і Canvas (малювання) — тонкий шар поверх логіки.

**Tech Stack:** HTML + JavaScript (ES modules), Canvas 2D, Pyodide (CDN, у Web Worker), Node 24 `node --test` для тестів логіки, Python (`py`) для самоперевірки задач. Жодних npm-залежностей.

**Spec:** `docs/superpowers/specs/2026-11-27-code-horror-design.md`

## Global Constraints

- Без фреймворків, збирача і npm-залежностей. `package.json` лише з `"type": "module"` і скриптом `test`.
- Код гравця виконується тільки в браузері (Pyodide у Web Worker).
- Інтерфейс українською. Ідентифікатори в коді — англійською.
- 1 клітинка карти = 1 м; швидкості в клітинках/с.
- Усі числа балансу — в `src/config.js`, стартові значення зі спеку:
  - гравець 4,0; мисливець 4,6; ходьба гравця 2,0 (тихо);
  - після першого удару: швидкість ×1,65 на 1,8 с; мисливець стоїть 2,7 с після влучання, 1,5 с після промаху;
  - перелаз вікна: гравець 0,5 с, мисливець 1,7 с; 3 перелази одного вікна гравцем за 60 с → вікно закрите для гравця на 30 с;
  - 4 генератори, треба 3; 2 удари = програш;
  - провальний запуск: кнопка запуску заблокована 3 с; повторні шуми частіше ніж раз на 1 с не створюються;
  - погоня закінчується, якщо бот не бачить гравця 8 с;
  - генератор ламається ботом не більше 2 разів і лише до відкриття виходу; відкритий вихід не закривається;
  - тайм-аут виконання коду гравця 3 с.
- Стартові значення, яких немає в спеку (рішення плану, підкручуються плейтестом): похибка шуму 3 клітинки (перк «Тихі клавіші»: 8 для першого провалу на кожному генераторі); бот бачить на 10 клітинок у конусі 90°; шум бігу — раз на 1 с, радіус 8, похибка 2; питання під час ремонту — шанс 1/30 щосекунди, 8 с на відповідь; атака бота: замах 0,25 с з відстані ≤ 1,0, влучання якщо в кінці замаху ≤ 1,3.
- Перед першим комітом спитати автора, чи можна комітити після кожної задачі (автор дозволяє коміти лише на прохання).
- Після кожної задачі дописати рядок у `docs/time-log.md` (план/факт, хв) і кілька речень у `docs/diary.md`.

## Review Focus

1. Код гравця з нескінченним циклом, синтаксичною помилкою або винятком → провальний запуск із шумом, гра не зависає (тести в Task 1 і Task 3).
2. Гравець перейменував або видалив функцію → «функцію не знайдено», провал, без падіння (тест у Task 1).
3. Гравець друкує в редакторі WASD/пробіл → персонаж не рухається, поки фокус у редакторі (ручна перевірка в Task 8).
4. Pyodide не завантажився (немає інтернету, CDN заблоковано) → екран завантаження показує зрозумілу помилку, а не нескінченне «завантаження» (ручна перевірка в Task 7).
5. До цілі бота немає шляху (вікно закрите, гравець у недосяжному місці) → бот переходить у патруль і не завмирає (тест у Task 5).

---

## Файли

```
index.html               розмітка: canvas + бічна панель + оверлеї
package.json             {"type":"module","scripts":{"test":"node --test tests/"}}
src/config.js            усі числа балансу (див. Global Constraints)
src/map.js               парсинг ASCII-карти, колізії, видимість, пошук шляху
src/map-data.js          сама карта (ASCII)
src/windows.js           правило блокування вікна
src/survivor.js          рух гравця, перелаз, удари
src/hunter.js            бот: стани, зір, слух, атака, злам генераторів
src/game.js              правила матчу: генератори, шум, питання, перки, перемога/програш
src/runner.js            обгортка над воркером: тайм-аут, перезапуск
src/python-worker.js     Pyodide у воркері
src/harness.py           запуск тестів задачі (спільний для браузера і перевірки)
src/ui.js                DOM: редактор, результат, питання, вибір перка, екран завантаження
src/render.js            малювання на canvas
src/main.js              ігровий цикл, клавіатура, зв'язування всього
data/tasks.js            задачі (export const TASKS)
data/questions.js        питання (export const QUESTIONS)
tools/check_tasks.py     самоперевірка задач через harness.py
tests/*.test.js          тести логіки (node --test)
tests/test_harness.py    тести harness.py (py)
docs/time-log.md, docs/diary.md, README.md
```

---

### Task 1: Репозиторій, harness і формат задач

**Files:**
- Create: `package.json`, `.gitignore`, `README.md` (заглушка), `docs/time-log.md`, `docs/diary.md`
- Create: `src/harness.py`, `data/tasks.js`, `tools/check_tasks.py`
- Test: `tests/test_harness.py`

**Interfaces:**
- Produces: `run_tests(code: str, fn_name: str, tests: list[dict]) -> dict` з ключами `passed: int`, `total: int`, `first_fail: {"args": str, "expected": str, "actual": str} | None`, `error: str | None`.
- Produces: формат задачі в `data/tasks.js`:
  `{ id: string, title: string, description: string, fnName: string, buggy: string, solution: string, tests: [{ args: string, expected: string }], level: 1|2|3 }`, де `args` — Python-літерал кортежу аргументів (напр. `"([1, 2, 3],)"`), `expected` — Python-літерал результату.

- [ ] **Step 1: `git init`, створити файли процесу.** `docs/time-log.md` — таблиця `| Задача | План, хв | Факт, хв | Примітка |`; `docs/diary.md` — заголовок і перший запис (дата, що вирішено в дизайні). `.gitignore`: `node_modules/`, `__pycache__/`.

- [ ] **Step 2: Написати тести harness**

`tests/test_harness.py` (запуск з кореня, імпорт через `sys.path.insert(0, "src")`):
```python
from harness import run_tests
T = [{"args": "([1, 2, 3],)", "expected": "6"}, {"args": "([],)", "expected": "0"}]
ok = "def total(xs):\n    return sum(xs)\n"
assert run_tests(ok, "total", T) == {"passed": 2, "total": 2, "first_fail": None, "error": None}
bad = "def total(xs):\n    return sum(xs[1:])\n"
r = run_tests(bad, "total", T)
assert r["passed"] == 1 and r["first_fail"] == {"args": "([1, 2, 3],)", "expected": "6", "actual": "5"}
r = run_tests("def total(xs) return 1", "total", T)          # синтаксична помилка
assert r["passed"] == 0 and r["error"].startswith("SyntaxError")
r = run_tests("def other(xs):\n    return 0\n", "total", T)   # функцію перейменовано
assert r["passed"] == 0 and r["error"] == "Функцію total не знайдено"
r = run_tests("def total(xs):\n    return xs[10]\n", "total", T)  # виняток у тесті
assert r["passed"] == 0 and r["first_fail"]["actual"].startswith("IndexError")
print("ok")
```

- [ ] **Step 3: Запустити — має впасти.** Run: `py -X utf8 tests/test_harness.py` → `ModuleNotFoundError: No module named 'harness'`.

- [ ] **Step 4: Реалізувати `run_tests` у `src/harness.py`.** `exec` коду в окремому словнику; функцію брати з нього; кожен тест: `fn(*ast.literal_eval(args))`, порівняння з `ast.literal_eval(expected)`; `actual` — `repr(результату)` або `"ІмяВинятку: повідомлення"`; `first_fail` — лише перший провалений тест. Помилка компіляції → `error = "SyntaxError: ..."`, `passed = 0`. Лише стандартна бібліотека (працює в Pyodide).

- [ ] **Step 5: Запустити — `ok`.**

- [ ] **Step 6: Дві стартові задачі й самоперевірка.** У `data/tasks.js` — 2 задачі рівня 1 (одна — off-by-one у циклі, одна — неправильна умова). `tools/check_tasks.py` читає `data/tasks.js` (вирізати JSON-масив між `export const TASKS =` і останнім `;`; масив пишеться як валідний JSON), і для кожної задачі перевіряє: `solution` проходить усі тести; `buggy` провалює хоча б один і не має синтаксичних помилок; `id` унікальні. Друкує `N tasks ok` або список помилок і виходить з кодом 1.

- [ ] **Step 7: Run:** `py -X utf8 tools/check_tasks.py` → `2 tasks ok`.

- [ ] **Step 8: Commit** (з дозволу автора): `git add -A && git commit -m "feat: python test harness and task format"`.

---

### Task 2: Карта

**Files:**
- Create: `src/config.js`, `src/map.js`, `src/map-data.js`
- Test: `tests/map.test.js`

**Interfaces:**
- Produces (`src/map.js`):
  - `parseMap(rows: string[]) -> { w, h, tiles: string[][], gens: {id, x, y}[], windows: {key, x, y}[], exit: {x, y}, survivorSpawn: {x, y}, hunterSpawn: {x, y} }`. Легенда: `#` стіна, `.` підлога, `W` вікно, `G` генератор (непрохідний), `E` вихід, `S` старт гравця, `H` старт бота. Координати об'єктів — центри клітинок (`x + 0.5`). `key` вікна — `"x,y"`.
  - `isSolid(map, tx, ty) -> boolean` — `#`, `G` і клітинки поза картою.
  - `hasLineOfSight(map, a, b) -> boolean` — вікна не закривають огляд, `#` і `G` закривають.
  - `findPath(map, from, to, isBlocked?: (tx, ty) => boolean) -> {x, y}[] | null` — BFS по клітинках, 4 напрямки, вікна прохідні, повертає центри клітинок без стартової.
  - `moveWithCollision(map, pos, dx, dy, radius) -> {x, y}` — окремо по осях, коло радіуса проти твердих клітинок. Вікно для цієї функції тверде (перелаз робить survivor/hunter).
- Produces (`src/config.js`): `export const CONFIG = {...}` з усіма числами з Global Constraints (імена: `SURVIVOR_SPEED`, `SURVIVOR_WALK_SPEED`, `HUNTER_SPEED`, `HASTE_MULT`, `HASTE_TIME`, `HIT_RECOVERY`, `MISS_RECOVERY`, `VAULT_TIME_SURVIVOR`, `VAULT_TIME_HUNTER`, `WINDOW_VAULT_LIMIT`, `WINDOW_VAULT_WINDOW`, `WINDOW_LOCK_TIME`, `GENS_REQUIRED`, `MAX_HITS`, `RUN_LOCK`, `NOISE_DEDUP`, `NOISE_ERROR`, `NOISE_ERROR_QUIET`, `CHASE_LOSE_TIME`, `MAX_BREAKS`, `RUN_TIMEOUT_MS`, `VIEW_RANGE`, `VIEW_CONE_DEG`, `RUN_NOISE_RADIUS`, `RUN_NOISE_ERROR`, `QUIZ_CHANCE_PER_SEC`, `QUIZ_TIME`, `ATTACK_RANGE`, `ATTACK_HIT_RANGE`, `ATTACK_WINDUP`, `ENTITY_RADIUS: 0.3`).

- [ ] **Step 1: Тести** (`tests/map.test.js`, маленька тестова карта прямо в тесті):
  - `parseMap` знаходить 1 вихід, усі `G` і `W`, старти; `gens[i].id` — `"g0"`, `"g1"`… у порядку читання.
  - `hasLineOfSight` через вікно — `true`; через `#` — `false`.
  - `findPath` обходить стіну; повертає `null`, коли ціль замурована; поважає `isBlocked`.
  - `moveWithCollision` не заходить у стіну, ковзає вздовж неї.
- [ ] **Step 2: Run** `node --test tests/` → FAIL (модуля немає).
- [ ] **Step 3: Реалізувати** `src/map.js`, `src/config.js`. `src/map-data.js` — карта ~32×20 з 4 `G`, 6–8 `W` у стінах між кімнатами, кількома «колами» навколо стовпів, `E` у кутку далеко від `S`.
- [ ] **Step 4: Run** `node --test tests/` → PASS.
- [ ] **Step 5: Commit** `feat: map parsing, collision, line of sight, pathfinding`.

---

### Task 3: Запуск Python у воркері

**Files:**
- Create: `src/runner.js`, `src/python-worker.js`
- Test: `tests/runner.test.js`

**Interfaces:**
- Consumes: `run_tests` з Task 1 (файл `src/harness.py`).
- Produces: `createRunner({ makeWorker: () => WorkerLike, timeoutMs }) -> { ready: Promise<void>, run(code: string, task) -> Promise<RunResult> }`.
  `RunResult = { passed, total, firstFail: {args, expected, actual} | null, error: string | null, timeout: boolean }`.
  `WorkerLike` — `{ postMessage(msg), terminate(), onmessage }`.
  Протокол воркера: вхід `{ type: "run", id, code, fnName, tests }`; вихід `{ type: "ready" }`, `{ type: "result", id, result }`, `{ type: "load-error", message }`.

- [ ] **Step 1: Тести з фейковим воркером** (`tests/runner.test.js`):
  - результат з воркера доходить до `run()` і перетворюється з `first_fail` на `firstFail`;
  - воркер не відповів за `timeoutMs` → `run()` дає `{ passed: 0, timeout: true, error: "Час вийшов (нескінченний цикл?)" }`, старий воркер `terminate()`, створено новий через `makeWorker`;
  - `load-error` → `ready` відхиляється з цим повідомленням.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Реалізувати** `src/runner.js` (одночасно лише один запуск; новий `run` чекає попереднього). `src/python-worker.js`: `importScripts` Pyodide з CDN (точну версію закріпити константою на початку файлу), `fetch("./harness.py")`, `pyodide.runPython(harness)`, на `run` викликати `run_tests` і віддати `result.toJs({dict_converter: Object.fromEntries})`; будь-яка помилка завантаження → `load-error`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Ручна перевірка в браузері:** тимчасова сторінка `scratch.html` (не комітити) з `python -m http.server`: запуск правильного коду → `passed == total`; `while True: pass` → через 3 с `timeout: true`, наступний запуск працює.
- [ ] **Step 6: Commit** `feat: pyodide worker runner with timeout`.

---

### Task 4: Гравець і вікна

**Files:**
- Create: `src/windows.js`, `src/survivor.js`
- Test: `tests/survivor.test.js`

**Interfaces:**
- Consumes: `map.js`, `CONFIG`.
- Produces (`src/windows.js`): `createWindowState() -> Map<key, number[]>`, `isLockedForSurvivor(ws, key, now) -> boolean`, `recordSurvivorVault(ws, key, now) -> void`. Правило: перелази старші за `WINDOW_VAULT_WINDOW` (60 с) викидаються; якщо після запису їх `WINDOW_VAULT_LIMIT` (3) — вікно закрите для гравця до `now + WINDOW_LOCK_TIME` (30 с). Мисливця правило не стосується.
- Produces (`src/survivor.js`): `createSurvivor(spawn) -> { x, y, hits: 0, hasteUntil: 0, vault: null | {to, until}, running: boolean }`; `updateSurvivor(s, input: {dx, dy, walk, vault}, map, ws, now, dt) -> void`; `hitSurvivor(s, now) -> "injured" | "down"`.
  Перелаз: якщо `input.vault` і гравець стоїть поруч із вікном (≤ 0,8 від центру), вікно не закрите → `s.vault = {to: точка по інший бік, until: now + 0.5}`, під час перелазу рух ігнорується, у кінці — переміщення і `recordSurvivorVault`.

- [ ] **Step 1: Тести:**
  - швидкість: рух 1 с вправо по відкритому коридору → `x` зросло на 4,0 (±0,01); з `walk` → 2,0; після `hitSurvivor` протягом 1,8 с → 6,6, потім знову 4,0;
  - `hitSurvivor` двічі → `"injured"`, потім `"down"`;
  - перелаз займає 0,5 с і переносить на інший бік;
  - три перелази одного вікна за 60 с → четвертий заборонено; через 30 с знову можна; перелази, розкидані на 70 с (0, 35, 70), вікно не закривають;
  - `isLockedForSurvivor` не залежить ні від чого, крім часу перелазів (немає параметра «погоня»).
- [ ] **Step 2: Run** → FAIL. **Step 3: Реалізувати.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: survivor movement, vaulting, window lock rule`.

---

### Task 5: Мисливець-бот

**Files:**
- Create: `src/hunter.js`
- Test: `tests/hunter.test.js`

**Interfaces:**
- Consumes: `map.js`, `CONFIG`, форма `survivor` з Task 4.
- Produces: `createHunter(spawn) -> { x, y, state: "patrol"|"investigate"|"chase"|"search", target, path, lastSeen, lastSeenAt, stateUntil, recoverUntil, windup: null|number, vault, knownFixed: Set<genId> }`.
  `canSee(h, survivor, map) -> boolean` — відстань ≤ `VIEW_RANGE`, кут ≤ `VIEW_CONE_DEG/2` від напрямку руху, `hasLineOfSight`.
  `updateHunter(h, world, now, dt, rng) -> Event[]`, де `world = { map, survivor, gens: {id, x, y, fixed, breaks}[], noises: {x, y, t, radius}[], exitOpen }`, `rng: () => number`. Бот реагує на шум, лише якщо відстань до точки шуму ≤ `radius` (`Infinity` для провальних запусків і питань).
  `Event = {type: "hit"} | {type: "miss"} | {type: "break", genId}`.

Поведінка (стани):
- **patrol:** іде до випадкового генератора (не того самого, що щойно); поруч із ним, якщо `fixed && breaks < MAX_BREAKS && !exitOpen && knownFixed.has(id)` — ламає (подія `break`, 1,8 с стоїть). Генератор потрапляє в `knownFixed`, коли бот бачить його (`hasLineOfSight`, ≤ `VIEW_RANGE`) полагодженим.
- **investigate:** новий шум (`t` > останнього обробленого) → іде до точки шуму, там оглядається 4 с → patrol.
- **chase:** `canSee` → chase з будь-якого стану; оновлює `lastSeen`; рухається шляхом до гравця; якщо ≤ `ATTACK_RANGE` і не відновлюється → замах `ATTACK_WINDUP`, у кінці `hit` (≤ `ATTACK_HIT_RANGE`) або `miss`; після — стоїть `HIT_RECOVERY` / `MISS_RECOVERY`. Не бачить `CHASE_LOSE_TIME` → search.
- **search:** іде до `lastSeen`, нишпорить 6 с навколо → patrol.
- Немає шляху до цілі → patrol з новою ціллю (без завмирання).
- Перелаз вікна займає `VAULT_TIME_HUNTER`, правило блокування бота не стосується.

- [ ] **Step 1: Тести** (детермінований `rng`, маленькі карти):
  - гравець у полі зору → `chase`; за стіною → не бачить; позаду (поза конусом) → не бачить;
  - чейз без видимості 8 с → `search`, ще 6 с → `patrol`;
  - шум → `investigate` до точки шуму;
  - поруч ≤ 1,0 → через 0,25 с подія `hit`; далі 2,7 с без руху; гравець відбіг на 2 клітинки за час замаху → `miss`, 1,5 с стоїть;
  - злам: `fixed`, бачив → подія `break`; при `breaks === 2` або `exitOpen` → немає події; не бачив полагодженим → немає події;
  - Review Focus 5: ціль недосяжна → бот у `patrol`, позиція змінюється протягом 5 с.
  - перелаз бота займає 1,7 с.
- [ ] **Step 2: Run** → FAIL. **Step 3: Реалізувати.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: hunter bot state machine`.

---

### Task 6: Правила матчу

**Files:**
- Create: `src/game.js`
- Test: `tests/game.test.js`

**Interfaces:**
- Consumes: усе з Tasks 2, 4, 5; формат задачі з Task 1; `RunResult` з Task 3.
- Produces:
  - `createGame({ map, tasks, questions, perk: "debugger"|"quietKeys", rng }) -> state` з полями `status: "playing"|"won"|"lost"`, `now`, `survivor`, `hunter`, `windows`, `gens: {id, x, y, task, code, fixed, breaks, failedOnce, runLockedUntil}[]`, `noises`, `exitOpen`, `quiz: null | {question, until}`, `usedTaskIds: Set`, `lastNoiseAt`.
  - `step(state, input, dt) -> void` — оновлює гравця, бота (передає `world`), застосовує події (`hit` → `hitSurvivor`, `"down"` → `lost`; `break` → `breakGenerator`), шум бігу, перемогу (вихід відкритий і гравець на клітинці `E` → `won`), випадкові питання (лише коли `input.editorGenId` не `null`).
  - `canRun(state, genId) -> boolean` — `now >= runLockedUntil`.
  - `applyRunResult(state, genId, result: RunResult) -> void` — успіх (`passed === total` і без `error`/`timeout`) → `fixed = true`, тихо; після 3-го полагодженого → `exitOpen = true`. Інакше → `runLockedUntil = now + RUN_LOCK`, `emitNoise` з похибкою (`NOISE_ERROR_QUIET`, якщо перк `quietKeys` і `!failedOnce`; інакше `NOISE_ERROR`), `failedOnce = true`.
  - `emitNoise(state, pos, errorRadius, hearRadius = Infinity) -> boolean` — не частіше ніж раз на `NOISE_DEDUP`; точка зсунута випадково в межах `errorRadius`; кладе `{x, y, t: now, radius: hearRadius}` у `state.noises`. Біг (`survivor.running`) викликає її раз на 1 с з `RUN_NOISE_ERROR` і `RUN_NOISE_RADIUS`.
  - `answerQuiz(state, correct: boolean) -> void` — помилка → шум як від провального запуску; час вийшов обробляє `step`.
  - `breakGenerator(state, genId) -> void` — `fixed = false`, `breaks++`, нова задача: `pickTask(state, level 1)`.
  - `pickTask(state, maxLevel) -> task` — невикористана задача рівня ≤ `maxLevel`; якщо таких немає — найдавніше використана (повтор).
  - `visibleResult(state, result) -> { passed, total, firstFail | null, error }` — `firstFail` лише з перком `debugger`.

- [ ] **Step 1: Тести:**
  - на старті 4 генератори, у кожного своя задача, перший — рівня 1;
  - успішний запуск → `fixed`, шуму немає; третій полагоджений → `exitOpen`; гравець на `E` після цього → `won`;
  - провальний запуск → шум, `canRun` = `false` 3 с; два провали з різницею 0,5 с → один шум;
  - `quietKeys`: перший провал на генераторі — похибка до 8, другий — до 3 (перевірити відстань шуму від гравця на 1000 сидах rng);
  - `timeout: true` або `error` → провал із шумом;
  - `break` → генератор незлагоджений, `breaks` 1, нова задача з іншим `id`; після `exitOpen` подія `break` нічого не робить;
  - вичерпання пулу (2 задачі, 4 генератори) → `pickTask` повертає повтор, не `undefined`;
  - два `hit` → `lost`;
  - `visibleResult` без `debugger` не має `firstFail`.
- [ ] **Step 2: Run** → FAIL. **Step 3: Реалізувати.** **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat: match rules, noise, perks`.

---

### Task 7: Інтерфейс (DOM)

**Files:**
- Create: `index.html`, `src/ui.js`

**Interfaces:**
- Consumes: `visibleResult` (Task 6), `RunResult` (Task 3).
- Produces (`src/ui.js`):
  - `showLoading(): { done(), fail(message) }` — повноекранний оверлей «Завантаження Python…»; `fail` показує «Не вдалося завантажити Python: …. Перевірте інтернет і оновіть сторінку».
  - `choosePerk(): Promise<"debugger"|"quietKeys">` — два варіанти з описом українською.
  - `createEditor({ onRun(code), onClose() }) -> { open(gen), close(), showResult(visible), setRunEnabled(bool), isOpen(), hasFocus() }` — бічна панель праворуч (карта видна): назва й опис задачі, `<textarea>` (Tab вставляє 4 пробіли), кнопки «Запустити тести» і «Закрити (Esc)», рядок результату («Пройдено 2 з 4» / з перком — вхід, очікуване, отримане / текст помилки).
  - `showQuiz(question, seconds): Promise<boolean>` — оверлей поверх панелі з кодом, варіантами і таймером; `false`, якщо час вийшов.
  - `showEnd(status: "won"|"lost", onRestart)`.

- [ ] **Step 1: Розмітка і стилі** в `index.html`: `<canvas id="game">` ліворуч, `<aside id="editor" hidden>` праворуч, контейнер оверлеїв; темна палітра; `lang="uk"`; кнопки — справжні `<button>`, елементи панелі мають підписи (доступність).
- [ ] **Step 2: Реалізувати `src/ui.js`.**
- [ ] **Step 3: Ручна перевірка** (тимчасовий виклик у `main.js` або консоль): Tab у textarea вставляє пробіли і не перемикає фокус; Esc закриває панель; Review Focus 4: заблокувати CDN (DevTools → Network request blocking на `cdn.jsdelivr.net`) → оверлей показує помилку, не крутиться вічно.
- [ ] **Step 4: Commit** `feat: editor panel, quiz, perk choice, loading screen`.

---

### Task 8: Малювання, цикл гри — перша грабельна версія

**Files:**
- Create: `src/render.js`, `src/main.js`

**Interfaces:**
- Consumes: усе попереднє.
- Produces: `render(ctx, state, view)` — клітинки, вікна (закриті для гравця — іншим кольором), генератори (зламаний/полагоджений/кількість зламів), вихід (закритий/відкритий), гравець (поранений — інший колір, ривок — слід), бот, кільця шуму бігу, індикатор близькості мисливця (рамка екрана червоніє в межах 16 клітинок), лічильник «Генератори: N/3».

- [ ] **Step 1: `src/main.js`:** завантаження (Task 7 `showLoading` поки `runner.ready`), вибір перка, `createGame` з `rng = Math.random`, цикл `requestAnimationFrame` з `dt` (обмежити 0,05 с), клавіші WASD/стрілки — рух, Shift — ходьба, Пробіл — перелаз, E — відкрити редактор біля генератора (≤ 1,2). **Поки `editor.hasFocus()` — клавіші гри ігноруються** (Review Focus 3). Код генератора зберігається в `gen.code` при закритті панелі. Кнопка запуску → `canRun` → `runner.run` → `applyRunResult` → `editor.showResult(visibleResult(...))`; `setRunEnabled` за `canRun`. Питання: коли `state.quiz` з'являється — `showQuiz` → `answerQuiz`. Кінець → `showEnd` → перезапуск.
- [ ] **Step 2: `src/render.js`.**
- [ ] **Step 3: Ручний плейтест** (`py -m http.server` у корені, `http://localhost:8000`):
  - друк `wasd` у редакторі не рухає персонажа;
  - провальний запуск → бот іде в бік шуму; кнопка неактивна 3 с;
  - полагодити 3 генератори → вихід відкривається, дійти → «Перемога»;
  - два удари → «Програш»; після першого — помітний ривок;
  - вікно після 3 перелазів за хвилину закривається на 30 с;
  - зірвати погоню за кутом → бот шукає і повертається до патруля.
- [ ] **Step 4: Записати в `docs/diary.md` враження з першого плейтесту** (що нудно/несправедливо) — це вхід для балансу.
- [ ] **Step 5: Commit** `feat: playable first version`.

**Віха:** після цієї задачі гра грається від початку до кінця. Показати автору перед Task 9.

---

### Task 9: Контент

**Files:**
- Modify: `data/tasks.js`
- Create: `data/questions.js`

**Interfaces:**
- Consumes: формат задачі (Task 1); `QUESTIONS` формат: `{ id, code: string, prompt: string, options: string[], answer: number }`.

- [ ] **Step 1: Довести пул до ≥ 10 задач:** по 3–4 рівнів 1, 2, 3; теми — цикли, індекси, умови, рядки, списки, словники, функції; у кожної ≥ 3 тести, включно з крайніми (порожній список, нуль, один елемент). Опис українською, без підказки, де баг.
- [ ] **Step 2: Run** `py -X utf8 tools/check_tasks.py` → `10 tasks ok` (або більше).
- [ ] **Step 3: ~20 питань** «що виведе цей код» з 3–4 варіантами. Самоперевірка: додати в `tools/check_tasks.py` перевірку питань — виконати `code` з перехопленням `print`, порівняти з `options[answer]`.
- [ ] **Step 4: Run** → `10 tasks ok, 20 questions ok`.
- [ ] **Step 5: Показати автору список задач** для оцінки складності; виправити за відгуком.
- [ ] **Step 6: Commit** `content: task and question pools`.

---

### Task 10: Публікація

**Files:**
- Modify: `README.md`

- [ ] **Step 1: README:** що це за гра (2–3 речення), як грати (клавіші, перки), як запустити локально, як запустити тести (`node --test tests/`, `py -X utf8 tests/test_harness.py`, `py -X utf8 tools/check_tasks.py`), посилання на спек і план.
- [ ] **Step 2: Автор створює репозиторій на GitHub** (акаунт автора), Claude допомагає з `git remote add` і `git push` — лише з явного дозволу автора.
- [ ] **Step 3: Увімкнути GitHub Pages** (Settings → Pages → гілка `main`, корінь). Перевірити посилання з іншого браузера: гра вантажиться і грається.
- [ ] **Step 4: Commit** `docs: readme`.
