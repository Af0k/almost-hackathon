# Code Horror — Round 4 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement Round 4 items 1 (map rebuild; thin walls + NE sample gym already done), 2, 3, 4, 5, 7, 8, 9 of the spec. Item 6 (smarter hunter) is out of scope.

**Architecture:** Same modules as round 3: pure logic in `map/survivor/hunter/game/windows/pallets` (Node-testable), thin `render/main/ui` on top, game-to-sound via `s.events`. Movement becomes velocity-based (items 4+8) in `survivor.js` and `hunter.js`; everything else (exhaustion, loud vault, scratches, hints, attack) hangs off that state. New files only: `src/scratches.js`, `src/hints.js` (+ their tests).

**Tech Stack:** Vanilla JS ES modules, Canvas 2D, Web Audio, `node --test`, `py -X utf8`.

**Spec:** `docs/superpowers/specs/2026-11-27-code-horror-design.md`, section «Раунд 4» (items 1–9). It overrides earlier sections. Done already: `.superpowers/sdd/2026-11-27-code-horror-round4/task-1-report.md`, sample gym in `.superpowers/sdd/2026-11-27-code-horror-round3/sample-gym.md`.

## Global Constraints

- No new dependencies, no build step, no audio files. Least code: no options/abstractions nobody asked for.
- Every balance number or player-visible tunable goes in `src/config.js` (colours/alphas in `PALETTE` in `render.js`). Interface in Ukrainian, identifiers in English; Ukrainian strings exactly as in this plan.
- Do not touch `data/tasks.js`, `data/questions.js`, `tools/check_tasks.py`.
- After every task all three checks are green: `node --test`, `py -X utf8 tests/test_harness.py`, `py -X utf8 tools/check_tasks.py`.
- Commit per task (`git add` only the task's files), message ends with trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. After each task add one line to `docs/time-log.md` and `docs/diary.md` (round-3 convention).
- Visual checks (render tasks): `py -m http.server 8000 --bind 127.0.0.1` from the root, `http://127.0.0.1:8000/?debug`, drive state via `__state()` and `(await import('/src/game.js')).step(__state(), input, 0.05)` from the console (rAF is throttled in background tabs). Show screenshots to the author.
- Input contract after Task 1: `{ dx, dy, run, vault, interact, heal, flash, editorGenId }`; `walk` no longer exists.

## Review Focus

- Shift held but blocked against a wall (or with no direction): no scratches, no fast vault, no noise beyond the existing running noise (tests in Tasks 1, 5).
- Fast vault right after a sharp turn or a stop: speed is below 90 %, must be medium/slow, not fast (Task 1).
- Scratch marks that expire while the hunter is searching: he must not walk to a mark that no longer exists (Task 5).
- Standing pallet and a window both within reach: the hint and the action agree (pallet wins) (Task 7).
- Hunter recovering (25 % speed) next to a window or dropped pallet: does NOT vault or break (like DBD: only slow walking during recovery), never lunges, never tunnels through; acts normally once recovery ends (Task 8).

---

### Task 1: Shift = run, survivor inertia, vault kind from real speed (items 4 + 8, survivor)

**Files:**
- Modify: `src/config.js`, `src/survivor.js`, `src/main.js:93-100` (`readInput`)
- Test: `tests/survivor.test.js`, `tests/game.test.js`, `tests/pallets.test.js`, `tests/sound.test.js` (rename `walk`)

**Interfaces:**
- Produces config: `SURVIVOR_ACCEL_TIME: 0.4` (s from 0 to `SURVIVOR_SPEED`; acceleration constant = `SURVIVOR_SPEED / SURVIVOR_ACCEL_TIME`), `VAULT_FAST_SPEED_FRAC: 0.9`.
- Produces survivor fields: `vx, vy` (tiles/s, init 0), `walkSpeed` (init `CONFIG.SURVIVOR_WALK_SPEED`; Task 5 scales it for the perk).
- Produces `export function vaultPlan(s, map, ws, now): vault | null` in `survivor.js` — the old `startVault` body without `input`; returns `{ from, to, start, until, key, kind, pallet }` or null (no window/dropped pallet in reach, or window locked). `updateSurvivor` does `if (input.vault) { s.vault = vaultPlan(...); if (s.vault) return; }`. Tasks 7 uses it for hints.
- Input: `run` (bool) replaces `walk`. `readInput` in `main.js`: `run: held('ShiftLeft','ShiftRight')`; the editor-open input has `run: false`.

- [ ] **Step 1: Write failing tests** in `tests/survivor.test.js` (replace the `speed` and `vault kinds` tests; set velocity directly for vault cases with `s.vx = 0; s.vy = 4`):
  - `speed: run, walk, haste`: from rest, `run:true` 1 s along a corridor moves `4*1 − 4*0.4/2 = 3.2` (±0.02) and ends with `vx ≈ 4`; without `run` 1 s moves `2*1 − 2*0.2/2 = 1.8` and `s.running === false`; after a hit (haste) running 1 s — assert only that `vx` reaches `4*HASTE_MULT`.
  - `inertia`: at full run, zero input for 0.2 s → `vx ≈ 2.0` (±0.1), for 0.4 s → `vx ≈ 0`. Reverse input (`dx:-1`) from `vx=4`: at 0.2 s `vx > 0`, at 0.4 s `|vx| < 0.1`, at 0.8 s `vx ≈ -4`.
  - `blocked: running into a wall leaves speed 0` (`Math.hypot(vx,vy) < 0.1` after 0.5 s pressed into a wall).
  - `vault kinds` table (survivor at `{x:2.5,y:1.7}` in `vmap`, velocity set directly, `vault:true`): `vy=4` → `fast` 0.5 s; `vy=3.5` (< 90 %) → `medium` 0.9; `vx=2.9, vy=2.9` (45°) → `medium`; `vy=2` (walk speed) → `slow` 1.5; `vy=0` → `slow`.
- [ ] **Step 2: Run** `node --test tests/survivor.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** in `survivor.js`:
  - `updateSurvivor`: every tick (also with zero input) `desired = unit(dx,dy) * (len ? (input.run ? SURVIVOR_SPEED * haste : s.walkSpeed) : 0)`; move `(vx,vy)` toward `desired` by at most `SURVIVOR_SPEED / SURVIVOR_ACCEL_TIME * dt` (vector step, so a reversal passes through zero); move with `moveWithCollision(vx*dt, vy*dt)`; then set `vx,vy = actual displacement / dt` (blocked = speed dies). `s.running = !!input.run && len > 0`; `s.dir` updates only when `len > 0`; `stride` as before. During a vault velocity is left untouched.
  - `vaultPlan` kind: `speed = hypot(vx,vy)`; `aligned` = angle between `(vx,vy)` and `to − from` ≤ `VAULT_FAST_ANGLE_DEG`; `fast = speed >= VAULT_FAST_SPEED_FRAC * SURVIVOR_SPEED && aligned`; window: `kind = speed <= s.walkSpeed + 1e-6 ? 'slow' : fast ? 'fast' : 'medium'`; dropped pallet (no medium, author 2026-11-27): `kind = fast ? 'fast' : 'slow'`. Add test rows on a dropped pallet: `vy=4` → `fast`, `vy=3.5` → `slow``.
- [ ] **Step 4: Update every existing test and `main.js`** to the new semantics: `walk: true` → omit `run`, `walk: false`/absent used to mean running → add `run: true`; idle stays idle. In `game.test.js`/`pallets.test.js`/`sound.test.js` where a test needs a runner at full speed (`running emits noise`, Спринт tests `runIn`, vault tests at lines ~191/339/367, pallets vault test ~71), either pass `run: true` and warm up 0.5 s or set `g.survivor.vx/vy`; re-derive exact distances with `d = v*t − v*T/2` for `t ≥ T`.
- [ ] **Step 5: Run** all three checks — Expected: PASS.
- [ ] **Step 6: Commit** `feat: Shift runs, survivor inertia, fast vault needs speed and alignment`.

---

### Task 2: Hunter inertia (item 8, hunter)

**Files:**
- Modify: `src/config.js`, `src/hunter.js` (`createHunter`, `stepToward`, top of `updateHunter`)
- Test: `tests/hunter.test.js` (+ re-derive timing asserts if any fail)

**Interfaces:**
- Produces config `HUNTER_ACCEL_TIME: 0.25`; hunter fields `vx, vy` (init 0).
- Produces `stepToward(h, map, t, speed, dt, accel = CONFIG.HUNTER_SPEED / CONFIG.HUNTER_ACCEL_TIME)`. The lunge call passes `accel = Infinity` (instant lunge).

- [ ] **Step 1: Write failing tests** in `hunter.test.js`: (a) hunter chasing a visible survivor in a long corridor from rest for 1 s covers `4.6*1 − 4.6*0.25/2 ≈ 4.03` (±0.1) and has `vx ≈ HUNTER_SPEED`; (b) a 90° corner: speed just after the turn is lower than before it; (c) lunge reaches `LUNGE_SPEED` on the first tick; (d) standing states (blind/stun/search look) leave `vx = vy = 0`.
- [ ] **Step 2: Run** `node --test tests/hunter.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement.** At the top of `updateHunter`: `h.pvx = h.vx; h.pvy = h.vy; h.vx = h.vy = 0;` (so every standing/vault/attack tick ends with zero velocity — the hunter stops dead at targets and attack states by design; only start and turning are smooth). `stepToward`: desired velocity = unit(t − h) * speed; velocity = `(pvx,pvy)` moved toward desired by ≤ `accel*dt`; if remaining distance `d <= |v|*dt` snap to `t`; else `moveWithCollision`; then `vx,vy = displacement / dt`; keep `dir` and `stride` updates.
- [ ] **Step 4: Run** all three checks; fix timing-sensitive hunter/game tests by re-deriving with `v*t − v*T/2` (only if they fail) — Expected: PASS.
- [ ] **Step 5: Commit** `feat: hunter accelerates and turns smoothly`.

---

### Task 3: Exhaustion that waits while running + indicator (item 3)

**Files:**
- Modify: `src/game.js` (`createGame`, `haste`, `step`), `src/render.js` (new `drawExhaustion`, called from `render` after the HUD)
- Test: `tests/game.test.js`

**Interfaces:**
- Replaces `state.exhaustedUntil` (absolute time) with `state.exhaustLeft` (seconds, init 0). `haste(s, exhausts)`: `if (exhausts && s.exhaustLeft > 0) return; … s.exhaustLeft = CONFIG.EXHAUSTION_TIME`. In `step`, after `updateSurvivor`: `if (!s.survivor.running) s.exhaustLeft = Math.max(0, s.exhaustLeft - dt)`.

- [ ] **Step 1: Write failing tests** (`game.test.js`): `exhaustLeft` does not drop while the survivor runs (`run:true`, moving) and drops by `dt` per tick while walking, standing or vaulting; Спринт: after use `exhaustLeft === 40`, second use blocked until it reaches 0; Адреналін test sets `g.exhaustLeft = 999` and expects it unchanged. Rename the 7 `exhaustedUntil` uses in existing tests (`:352-406`).
- [ ] **Step 2: Run** `node --test tests/game.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** as above. `drawExhaustion(ctx, s, W)`: only when `s.exhaustLeft > 0`; circle r=22 at `(W/2, 34)`, dark fill; ring arc `exhaustLeft / EXHAUSTION_TIME` (amber while `sv.running` = frozen, bone while recovering); heart icon (two arcs + point) as outline with only its lower third filled red (clip), timer `Math.ceil(exhaustLeft)` under the heart.
- [ ] **Step 4: Run** all three checks — Expected: PASS. Visual check: set `__state().exhaustLeft = 25`, screenshot walking vs running.
- [ ] **Step 5: Commit** `feat: exhaustion pauses while running, DBD-style indicator`.

---

### Task 4: Fast vault is a loud reveal (item 5)

**Files:**
- Modify: `src/game.js` (`createGame`, vault noise block in `step`), `src/sound.js` (`MAP`), `src/synth.js` (`SOUNDS`), `src/render.js`
- Test: `tests/game.test.js`, `tests/sound.test.js`

**Interfaces:**
- State: `lastFastVaultAt: -Infinity` (dedup clock for `emitNoise`), `revealAt: -Infinity`. Config `REVEAL_SHOW_TIME: 1.5`.
- Event `{ type: 'reveal' }`; sound `reveal` in `MAP` and `SOUNDS` (e.g. `[['sawtooth', 700, 350, 0, 0.4, 0.4], ['sine', 1400, 700, 0, 0.3, 0.3]]`).

- [ ] **Step 1: Write failing tests** (`game.test.js`): a `fast` vault pushes exactly one noise with `radius === Infinity` at the exact survivor position (`emitNoise(s, pos, 0, Infinity, 'lastFastVaultAt')`), sets `revealAt = now`, pushes a `reveal` event; a hunter far away (real map, 40 tiles) switches to `investigate` with `target` equal to that position within one hunter update; `medium` still makes the radius-12 noise and no `reveal`; `slow` silent; with `quietVault` (ready) a fast vault makes neither noise nor `reveal`. Update the existing `fast and medium vaults make a radius-12 noise` test (fast no longer counts in `vaultNoises`). `sound.test.js`: a `reveal` event plays `reveal`.
- [ ] **Step 2: Run** `node --test tests/game.test.js tests/sound.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement** in `step`: when a vault starts and `!hush`: `kind === 'fast'` → the loud noise + `revealAt` + event; `kind === 'medium'` → existing radius-12 noise. `render.js`: for `REVEAL_SHOW_TIME` after `revealAt` draw an expanding red ring around the survivor and the text «Тебе засвітило!» top-centre (below the exhaustion circle); `reduced` → no ring, text only.
- [ ] **Step 4: Run** all three checks — Expected: PASS. Visual check of ring + text.
- [ ] **Step 5: Commit** `feat: fast vault reveals the survivor to the hunter`.

---

### Task 5: Scratch marks, hunter follows them, perks «Легка хода» / «Слідопит» (item 7, logic)

**Files:**
- Create: `src/scratches.js`
- Modify: `src/config.js`, `src/game.js` (`createGame`, `step`), `src/hunter.js` (search block), `src/ui.js` (`PERKS`)
- Test: `tests/scratches.test.js`, `tests/hunter.test.js`, `tests/game.test.js`

**Interfaces:**
- Config: `SCRATCH_STEP: 0.5` (tiles of running between patches), `SCRATCH_LIFE: 10`, `SCRATCH_LIGHT_FOOT: 5`, `SCRATCH_LINES: 12`, `SCRATCH_WIDTH: 1.2` (= 2 bodies), `PATHFINDER_WALK_MULT: 1.2`.
- `export function updateScratches(s, dt): void` in `scratches.js`. State `s.scratches: Mark[]`, `s.scratchAcc: number`. Mark = `{ x, y, t, until, life, lines: [{ x0, y0, x1, y1, c }] }`, `c` = 0 black, 1 red, 2 orange. Lines are generated with `s.rng` (never in render): centre uniform across the strip perpendicular to `survivor.dir` (`±SCRATCH_WIDTH/2`) and along `±SCRATCH_STEP/2`, random angle, length 0.12–0.3.
- Rule: while `survivor.running` and actual speed `hypot(vx,vy) > 0.1`, `scratchAcc += speed*dt`; each `SCRATCH_STEP` lays a mark; `life = SCRATCH_LIFE − (perks.has('lightFoot') ? SCRATCH_LIGHT_FOOT : 0)`, `until = now + life`; expired marks are removed each tick. Walking lays nothing.
- `createGame`: `if (s.perks.has('pathfinder')) s.survivor.walkSpeed *= CONFIG.PATHFINDER_WALK_MULT`.
- Perks in `ui.js` `PERKS`: `["lightFoot", "Легка хода", "Сліди бігу зникають на 5 с швидше."]`, `["pathfinder", "Слідопит", "Ходьба швидша на 20 %, а свої сліди бігу ти бачиш."]`.
- Hunter world gets `scratches: s.scratches`; in the `search` block the blood lookup becomes `[...(world.blood ?? []), ...(world.scratches ?? [])]` (same filter: newer than `max(lastSeenAt, bloodT)`, within `VIEW_RANGE`, line of sight; takes the newest). Expired marks are already gone from the list.

- [ ] **Step 1: Write failing tests:** `scratches.test.js` — running 2 s lays ≈ `speed*2/0.5` marks, walking and standing lay none, running pressed into a wall lays none; every line lies inside the strip (`|perpendicular offset| ≤ 0.6 + 0.3`), all three colours occur over 20 marks (seeded rng); a mark disappears after 10 s, after 5 s with `lightFoot`. `game.test.js` — `pathfinder` gives `survivor.walkSpeed === 2.4` and a vault at walking speed stays `slow`. `hunter.test.js` — in `search`, a visible mark newer than `lastSeenAt` becomes the only search point (mirror the existing blood test); a mark that expired (not in `world.scratches`) is ignored.
- [ ] **Step 2: Run** `node --test` on those files — Expected: FAIL.
- [ ] **Step 3: Implement** the above; call `updateScratches(s, dt)` in `step` right after `updateSurvivor`.
- [ ] **Step 4: Run** all three checks — Expected: PASS.
- [ ] **Step 5: Commit** `feat: scratch marks, Легка хода and Слідопит perks, hunter follows marks`.

---

### Task 6: Draw scratch marks (item 7, visual)

**Files:**
- Modify: `src/render.js` (in the clipped block next to the blood drops), `src/config.js` (`SCRATCH_FADE_MIN: 0.4`)
- Test: none in Node (canvas); manual check

**Interfaces:**
- Consumes `s.scratches` (Task 5). Visible only when `s.perks.has('pathfinder') || view.debug`.

- [ ] **Step 1: Implement.** Per mark `ctx.globalAlpha = 1 − (1 − SCRATCH_FADE_MIN) * age/life`; each line stroked with `lineWidth 0.03*T`, colours `PALETTE.scratch = ['#050505', '#c01818', '#ff9a1a']`; orange lines get `ctx.shadowColor = '#ff9a1a'; ctx.shadowBlur = 6` (reset afterwards). Batch: one path per colour per mark.
- [ ] **Step 2: Run** all three checks — Expected: PASS.
- [ ] **Step 3: Visual check** (`?debug`, run 3 s with `run:true`): strip ≈ 2 bodies wide, three colours, orange glows, older marks dimmer, gone after 10 s; frame time stays < 16.7 ms with ~80 marks. Show a screenshot to the author.
- [ ] **Step 4: Commit** `feat: draw scratch marks`.

---

### Task 7: Context action hints (item 2)

**Files:**
- Create: `src/hints.js`
- Modify: `src/render.js` (replace the two lines `E: підняти предмет` / `Тримай E: відкрити` at the HUD bottom; draw `hints(s)` as stacked lines bottom-centre of the canvas)
- Test: `tests/hints.test.js`

**Interfaces:**
- Consumes `vaultPlan` (Task 1), `tileNear`, `CONFIG.PALLET_REACH`, `CONFIG.CHEST_REACH`.
- Produces `export function hints(s): string[]` (pure). Order and exact strings:
  1. standing pallet within `PALLET_REACH` and not mid-vault → `Пробіл — скинути палету` (this wins over a window, like `dropPallet` in `step`); else `vaultPlan(sv, map, windows, now)` non-null and not mid-vault → `Пробіл — швидкий перелаз` / `Пробіл — середній перелаз` / `Пробіл — повільний перелаз` by `kind`;
  2. ground item within `CHEST_REACH` → `E — підняти`; else a closed chest within reach → `E — відкрити сундук`;
  3. `hits === 1` and (medkit or perk `selfHeal`) → `H — лікуватися`;
  4. item `flashlight` → `F — ліхтар`.

- [ ] **Step 1: Write failing tests** (`hints.test.js`, small maps + `createGame`): running at ≥ 3.6 toward a window → `швидкий`; standing at it → `повільний`; locked window → no vault hint; standing `P` and a window both near → only `скинути палету`; closed chest → `відкрити сундук`; item on ground near → `підняти`; hurt with medkit → `H — лікуватися`; hurt without medkit and without perk → no H line; flashlight in hand → `F — ліхтар`; nothing near → `[]`.
- [ ] **Step 2: Run** `node --test tests/hints.test.js` — Expected: FAIL.
- [ ] **Step 3: Implement `hints(s)`** and the render change (dark pill behind each line, same font as the HUD).
- [ ] **Step 4: Run** all three checks — Expected: PASS. Visual check near a window while running vs walking.
- [ ] **Step 5: Commit** `feat: contextual action hints`.

---

### Task 8: Hunter attack recovery moves slowly (item 9, logic)

**Files:**
- Modify: `src/config.js`, `src/hunter.js` (`advance`, `updateHunter`), `src/game.js` (hit handling), `src/sound.js` (`MAP`), `src/synth.js` (`SOUNDS`)
- Test: `tests/hunter.test.js`, `tests/game.test.js`, `tests/pallets.test.js`, `tests/sound.test.js`

**Interfaces:**
- Config `RECOVERY_SPEED_MULT: 0.25`; `HIT_RECOVERY 2.7` / `MISS_RECOVERY 1.5` unchanged.
- Hunter fields `recoverStart: -Infinity`, `bloody: false` (set when the lunge ends: `recoverStart = now`, `bloody = close`).
- `advance(h, map, goal, now, dt, speed)` gains a `speed` parameter (passed to `stepToward`). In `updateHunter`: `const slow = now < h.recoverUntil`, `speed = HUNTER_SPEED * (slow ? RECOVERY_SPEED_MULT : 1)`; remove the early `if (now < h.recoverUntil) return events;`; the lunge start condition gets `!slow &&`; while `slow`, `advance` must not start a vault or a pallet break (it stops before the W/D tile instead); every `stepToward`/`advance` in chase/search/investigate/patrol uses `speed`.
- Hunter `hit` event gets `viaWindow: over(map, h, s, 'W')`. `game.js`: `e.viaWindow ? 'hitWindow' : 'hit'` event type (sound `hitWindow` in `MAP` and `SOUNDS`, e.g. `[['noise', 2500, 600, 0, 0.3, 0.8], ['square', 160, 60, 0, 0.2, 0.5]]`) and `s.hitFx = { x: survivor.x, y: survivor.y, t: now }`; both still call `hitSurvivor`.
- Test parking changes: the hunter can no longer be parked with `recoverUntil = Infinity`; replace by `stunUntil = Infinity` (and `recoverUntil = 0.8`/`= 0` wake-ups by `stunUntil = …`) in `game.test.js` (`:59, :174, :218, :229, :268, :300, :306, :362`), `pallets.test.js` (`:13, :45, :57`). Do not change `hunter.test.js:73/85` (they read the real `recoverUntil`).

- [ ] **Step 1: Write failing tests** (`hunter.test.js`): during recovery (`recoverUntil` in the future, survivor visible 8 away) the hunter moves ≈ 1.1 tiles in 1 s (in `(0.9, 1.2)`); with the survivor inside `LUNGE_RANGE` during recovery no `lunge` starts and no events; after `recoverUntil` it lunges again; a recovering hunter whose path crosses a window or dropped pallet does not vault or break (`h.vault`/`h.breaking` stay null; it waits at the obstacle) and does so right after `recoverUntil`; a hit with a `W` between them has `viaWindow: true`, in the open `false`; `recoverStart`/`bloody` set after hit (true) and miss (false). `game.test.js`: window hit pushes `hitWindow` and sets `hitFx`; open hit pushes `hit`.
- [ ] **Step 2: Run** `node --test` — Expected: FAIL (and the old parking fails until Step 3).
- [ ] **Step 3: Implement** the above; fix test parking.
- [ ] **Step 4: Run** all three checks — Expected: PASS.
- [ ] **Step 5: Commit** `feat: hunter keeps tracking at 25% speed while cleaning his weapon`.

---

### Task 9: Weapon, swing, window-hit effect, cleaning animation (item 9, visual)

**Files:**
- Modify: `src/render.js` (`drawHunter`, new window-hit effect), `src/game.js` (`swing` event), `src/sound.js`, `src/synth.js`, `src/config.js` (`SWING_TIME: 0.25`)
- Test: `tests/sound.test.js`, `tests/game.test.js`

**Interfaces:**
- Consumes `h.lunge`, `h.recoverStart`, `h.recoverUntil`, `h.bloody`, `s.hitFx` (Task 8).
- `game.js`: if the hunter had no `lunge` before `updateHunter` and has one after → `s.events.push({ type: 'swing' })`; sound `swing` (`[['noise', 3000, 800, 0, 0.18, 0.5]]`).

- [ ] **Step 1: Write failing tests:** `game.test.js` — a lunge start pushes exactly one `swing`; `sound.test.js` — `swing` and `hitWindow` events map to sounds.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** in `drawHunter` (local frame, +x = facing): a cleaver (handle + blade polygon) held at hand offset `(0.3, 0.35)`. States by time: `h.lunge` → raised (−70°); first `SWING_TIME` after `recoverStart` → blade sweeps −70° → +70° with a fading slash arc (radius ≈ 0.8, stroke alpha by progress); rest of the recovery → cleaning wipe (`sin(phase*12)*0.4` rad wobble, blade colour fades from red to steel when `bloody`); otherwise lowered. `reduced` → static pose, no arc or wobble. Window-hit effect: for 0.4 s after `s.hitFx.t` draw glass (blue) and plank (brown) shards from fixed angles (reuse `SPLAT`) at `hitFx`.
- [ ] **Step 4: Run** all three checks — Expected: PASS. Visual check: stage a lunge, a hit in the open, a hit through a window, a miss; screenshots to the author.
- [ ] **Step 5: Commit** `feat: visible weapon, swing, window-hit effect and cleaning animation`.

---

### Task 10: Rebuild the rest of the map in DBD style (item 1 remainder)

**Files:**
- Modify: `src/map-data.js` (all rows except the approved NE gym, rows 2–12 × cols 28–47)
- Test: `tests/map.test.js` (add one test), fix coordinates in `tests/game.test.js` and `tests/sound.test.js` where they hardcode real-map cells

**Interfaces:**
- Keep legend (`# W P C G S E H .`), size 48×32, 5 `G`, 3–4 `C`, `S`/`E`/`H` (keep their current cells: `S` (2,2), `E` (45,2), `H` (45,29) unless a constraint below forces a move).
- Placement plan (rows, cols): NW T+L, centre shack, SW jungle gym variant B (sample-gym.md §4, rotated/mirrored as needed), SE T+L, plus «3 Wall», «H Wall», «Emoji» as filler blocks between them; NE gym stays. Take shapes from the two guides cited in spec item 1 (Pro Game Guides «How to loop all map tiles», KOSGames «map specific jungle gyms»). If they cannot be read, use: **3 Wall** = three separate 3–5 tile walls in a staggered row, window mid-wall of the middle piece, pallet at an end; **H Wall** = two parallel walls bridged by a crossbar, window in the crossbar, pallet at one open end; **Emoji** = two short «eye» pillars and an arc «mouth» wall with a window in the mouth, pallet beside one eye; **shack** = ring of 4 walls with a door gap, one window, one pallet inside.
- Rules for every construction (spec item 1): 3–5 separate wall pieces, gaps between pieces ≥ 2 tiles (only the pallet corridor may be 1), window in the middle of a long wall (≥ 3 wall tiles each side), pallet in a gap between pieces or at an end, walls are 1-tile lines (no 2×2 `#`).

- [ ] **Step 1: Write the failing map test** in `map.test.js` (`real map is built from thin blocks`): `windows.length >= 9`, `pallets.length >= 10`, no 2×2 block of `#` inside the border, every `W`/`P` already satisfies the existing crossing checks; existing `real map` tests keep all their asserts (gens ≥ 12 apart, chests ≥ 6 from gens, spawn↔hunter ≥ 20, spawn↔exit ≥ 15, full reachability).
- [ ] **Step 2: Run** `node --test tests/map.test.js` — Expected: FAIL (counts).
- [ ] **Step 3: Rewrite `MAP_ROWS`** (outside the NE gym) with the placement plan and rules; keep the 1-tile floor margin at the map edge; after each block edit run `node --test tests/map.test.js`.
- [ ] **Step 4: Fix real-map coordinates** in `game.test.js` (`10.5,10.5`, `10.5,20.5`, `19.5,17.5`, `45.5,16.5`, `3.5,3.5`, …) and `sound.test.js:51`: move each to an open cell (no wall within 1 tile, clear line where the test needs sight) found with `isSolid`/`hasLineOfSight`; do not weaken asserts.
- [ ] **Step 5: Run** all three checks — Expected: PASS.
- [ ] **Step 6: Author check.** Screenshot the full map (`?debug`, camera panned over each block) and show the author before committing; apply their changes.
- [ ] **Step 7: Commit** `feat: rebuild map from DBD-style tiles`.

---

## Self-review (spec coverage)

- Item 1 remainder → Task 10; item 2 → 7; item 3 → 3; item 4 → 1; item 5 → 4; item 7 → 5, 6; item 8 → 1 (survivor), 2 (hunter); item 9 → 8, 9. Item 6 skipped as asked.
- Names used across tasks: `vaultPlan`, `walkSpeed`, `exhaustLeft`, `revealAt`, `scratches`, `recoverStart`, `bloody`, `hitFx`, input `run` — each defined once in the producing task.
