# Code Horror — Cunning Hunter + Invisible Teammates Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the spec sections «Вихід з генератора», «П. 6 — дизайн» (cunning hunter: weighted path, interception, pallet respect, light tricks, cornering) and «Баланс пораненого — „невидимі тіммейти“».

**Architecture:** All hunter logic stays in `src/hunter.js` on top of one new pathfinding option in `src/map.js` (`findPath` with per-tile extra cost → Dijkstra). Each rule is a small function that changes *where the hunter aims* or *which tiles it may enter*; the state machine (`patrol / investigate / chase / search`) is unchanged. Teammates are a timer in `src/game.js` plus one on-screen line in `src/render.js`.

**Tech Stack:** Vanilla JS ES modules, Canvas 2D, `node --test`, `py -X utf8`.

**Spec:** `docs/superpowers/specs/2026-11-27-code-horror-design.md` — the two sections at the very end (approved 2026-11-28) plus «Уточнення автора до п. 6 за малюнком». They override everything above them.

## Global Constraints

- No new dependencies, no build step. Least code: no options/abstractions nobody asked for.
- Every balance number goes in `src/config.js` (values below are «стартові», the author tunes them). Speeds already include `PACE`; costs derived from speed use `CONFIG.HUNTER_SPEED`, never a literal.
- Interface in Ukrainian, identifiers in English; Ukrainian strings exactly as in this plan.
- Do not touch `data/`, `tools/check_tasks.py`, the map (`src/map-data.js`).
- After every task all three are green: `node --test`, `py -X utf8 tests/test_harness.py`, `py -X utf8 tools/check_tasks.py`. Existing tests may change only where this plan changes the behaviour they pin; list every changed assertion in the report with the reason.
- No «fake retreat» behaviour anywhere (author: players don't do it).
- Commit per task with `git commit -- <paths>` (only the task's files), message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Files with CRLF: keep line endings.
- Hunter tasks (2–6): after the task, `node tools/pathsim.mjs` on the full map must report `fails 0` (run in chunks, see Task 2).

**Execution order:** 0, 1, 2, 7, 8, 3, 4, 5, 6.

## Review Focus

- Survivor parks forever next to a standing pallet in a corridor with no detour: the hunter waits at most `PALLET_RESPECT_TIME`, then goes through (Task 4).
- Survivor runs into a wall or the map edge: the interception point is clipped to walkable floor, never inside a wall or across a window (Task 3).
- Survivor leaves the loop mid-trick (runs into the open) or the hunter is stunned/blinded mid-trick: the trick ends, `face` follows movement again on the next tick (Task 5).
- Teammate stage lands on the generator the player has open in the editor: excluded, the player's code is never swapped under them (Task 1).
- Recovering hunter (25 % speed) with the new aims: still never vaults, breaks or lunges (existing round-4 rule; Tasks 2–6 keep the `slow` guards).

---

### Task 0: Easy exit from the generator panel

**Files:**
- Modify: `src/main.js` (`keydown` handler `main.js:59-74`, canvas `#game`), `src/ui.js` (`createEditor`: panel `keydown` `ui.js:86-92`, button label `ui.js:75`)

Spec «Вихід з генератора». The panel closes through the existing `editor.close()` (it calls `onClose`, which saves the code):
1. **Esc always:** with the panel open, Esc closes it wherever focus is (also when focus is on the page/canvas, which today does nothing).
2. **Click on the map:** `pointerdown` on `#game` while the panel is open → close.
3. **Movement keys when focus is not in the textarea** (`KeyW/A/S/D`, arrows; e.g. focus on a panel button or on the page): close, and the key counts as held at once (`keys.add(e.code)`), so the survivor moves on that same press. While the textarea has focus, nothing changes (WASD are letters, Tab indents).
- Button label: `Закрити (Esc / клік по карті)`.
- While a quiz overlay is open, Esc/clicks belong to the quiz: do not close the editor through it (check how `showQuiz` handles keys and keep that behaviour).

No unit test (DOM wiring, no test harness for `main.js`). Verification is the controller's, in the browser: open a generator, then for each of (1) Esc with focus in the textarea, (2) click the map, (3) click «Запустити тести» then press D, (4) click the map, then Esc — the panel closes, code typed before is still there on reopen, and in (3) the survivor moves right. Typing `wasd` in the textarea stays text.

- [ ] **Step 1:** Implement. **Step 2:** All three checks green. **Step 3:** Commit `feat: leave the generator panel with Esc, a map click or a movement key`.

---

### Task 1: Invisible teammates

**Files:**
- Modify: `src/config.js`, `src/game.js` (`createGame`, `step`), `src/render.js` (message next to «Тебе засвітило!», `render.js:120-126`), `src/sound.js` (`MAP`)
- Test: `tests/game.test.js`, `tests/sound.test.js`

**Interfaces:**
- Config: `TEAM_STAGE_TIME: 40` (s of summed chase time per teammate stage), `TEAM_SHOW_TIME: 3` (s the message stays).
- State: `s.teamChase` (s accumulated, starts 0, never reset between chases), `s.teamAt` (time of last teammate stage, starts `-Infinity`).
- Event: `{ type: 'teamStage', genId }`; `sound.js` maps `teamStage → 'stage'`.

Rules (spec): while `s.hunter.state === 'chase'`, add `dt` to `s.teamChase`. Each time it reaches `TEAM_STAGE_TIME`, subtract it and give +1 stage to one random (`s.rng`) generator with `stage < CONFIG.GEN_STAGES - 1` (the final stage is always the player's), excluding `input.editorGenId`. Do it like `applyRunResult`'s success branch: `stage++`, `regressing = false`, new task via `pickTask(s, g.stage + 1, g.task.id)`. No candidate (or `s.exitOpen`) → the tick is spent, nothing happens. Message text, drawn for `TEAM_SHOW_TIME` below the reveal line (y ≈ 120): `Хтось полагодив етап генератора`.

- [ ] **Step 1: Failing tests** in `tests/game.test.js`:
  - `teammates: 40 s of chase gives one non-final stage` — force `s.hunter.state = 'chase'` each step for 40 s (dt 0.05); exactly one gen has `stage === 1`, one `teamStage` event, `s.teamAt` set. 39.9 s → none.
  - `teammates: chase time sums across chases` — 20 s chase, 10 s patrol, 20 s chase → one stage.
  - `teammates: never the last stage, never the open editor gen` — all gens at `GEN_STAGES - 1` except the one in `editorGenId` → after 40 s nothing changes.
  - `teammates: stops a regression` — candidate gen regressing → `regressing === false` after the stage.
  - `tests/sound.test.js`: `teamStage` plays `stage`.
- [ ] **Step 2:** `node --test` → the new tests FAIL.
- [ ] **Step 3:** Implement as above.
- [ ] **Step 4:** All three checks green.
- [ ] **Step 5:** Commit `feat: invisible teammates repair stages during chases`.

---

### Task 2: Weighted path (Dijkstra) + `tools/pathsim.mjs`

**Files:**
- Modify: `src/map.js` (`findPath`), `src/hunter.js` (`advance`, `reachable`)
- Create: `tools/pathsim.mjs` (copy from `C:\Users\user\AppData\Local\Temp\claude\ec29f026d20d029c\4634fe87-25b7-4b2e-98f2-3c34d0bf05ce\scratchpad\pathsim.mjs`, root path made relative: `new URL('../src/', import.meta.url)`)
- Test: `tests/map.test.js`, `tests/hunter.test.js`

**Interfaces:**
- `findPath(map, from, to, isBlocked = () => false, cost = null)` — `cost(tx, ty)` returns the extra cost (in tiles, ≥ 0) of entering that tile on top of 1. `cost === null` → today's BFS, unchanged output. With `cost` → Dijkstra (binary heap or bucket queue, implementer's choice), same return shape.
- `hunter.js` exports `hunterCost(map)` → `(tx, ty) => 'W' ? VAULT_TIME_HUNTER * HUNTER_SPEED : 'D' ? PALLET_BREAK_TIME * HUNTER_SPEED : 0`. `advance` and `reachable` pass it.
- `pathsim.mjs` uses the same `hunterCost` (windows stay blocked in the sim as today: it checks walking geometry).

- [ ] **Step 1: Failing tests:**
  - `map.test.js` `findPath with cost: takes a longer detour when the window is dearer` — a ring corridor where the window route is 3 tiles and the walk-around is 5: with `hunterCost` the path has no `W` tile; with a walk-around of 20 the path goes through `W`. Same pair with `cost = null` → identical to the old BFS result.
  - `hunter.test.js` `chase: walks around a dropped pallet when the detour is shorter than breaking` — `D` between hunter and survivor, detour 6 tiles → no `palletBreak` event, hunter ends on the far side; detour 15 tiles → `palletBreak`.
- [ ] **Step 2:** Tests FAIL.
- [ ] **Step 3:** Implement. Performance bar: 1000 `findPath(…, hunterCost(map))` calls between random floor tiles of the real map take < 1 s in Node (measure once, put the number in the report).
- [ ] **Step 4:** All three checks green; `node tools/pathsim.mjs 0 47 0 15` and `node tools/pathsim.mjs 0 47 16 31` → `fails 0` (each chunk ~10 min; run in background).
- [ ] **Step 5:** Commit `feat: hunter weighs vaults and pallet breaks (Dijkstra)`.

---

### Task 3: Interception

**Files:**
- Modify: `src/config.js`, `src/hunter.js` (chase branch, `update`)
- Test: `tests/hunter.test.js`

**Interfaces:**
- Config: `INTERCEPT_LEAD: 0.8` (max lead, s).
- `hunter.js` exports `aimPoint(h, s, map)` → `{ x, y }`:
  - `s.vault` → `s.vault.to` (the landing spot).
  - else `lead = min(INTERCEPT_LEAD, dist(h, s) / HUNTER_SPEED)`; walk from `s` along `(s.vx, s.vy) * lead` in 0.25-tile steps while `canWalk(map, s, q, ENTITY_RADIUS)`; return the last good point (`s` itself if the first step fails). Missing `vx/vy` → 0.
- Chase uses `aimPoint` instead of `s` for `stepToward` / `advance` while it sees the survivor. The lunge still targets the real `s`; `lastSeen` stays the real position.

- [ ] **Step 1: Failing tests:**
  - `aimPoint: leads a runner, clipped at a wall` — survivor at (5.5, 1.5) in `hall` running +x at `SURVIVOR_SPEED`, hunter 8 tiles away → aim x > 5.5 and ≤ 5.5 + INTERCEPT_LEAD·speed; survivor 0.5 from the east wall → aim stays on floor (`canWalk` from s).
  - `aimPoint: vaulting survivor → landing spot`.
  - `chase: cuts ahead of a crossing runner` — open room, survivor running +x across the hunter's front → after 0.5 s the hunter's x has moved further +x than it would chasing `s` directly (compare against a run with `INTERCEPT_LEAD` temporarily 0, restore after).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** checks + pathsim green. **Step 5:** Commit `feat: hunter aims where the survivor will be`.

---

### Task 4: Pallet respect

**Files:**
- Modify: `src/config.js`, `src/hunter.js`
- Test: `tests/hunter.test.js`

**Interfaces:**
- Config: `PALLET_THREAT_RADIUS: 1.5` (survivor within this of a `P` tile centre makes it «live»), `PALLET_RESPECT_TIME: 3` (max wait when there is no detour), `PALLET_PRESSURE_CHANCE: 0.4`.
- State: `h.respectSince` (null or time the wait started), `h.palletRoll` (`{ key, pressure }` — one roll per live pallet encounter, key = tile `x,y`).

Pressure (spec «Замах, вікна й палети» п. 3): when a pallet becomes live, roll `rng() < PALLET_PRESSURE_CHANCE` once for it. Pressure → none of the rules below apply to that pallet: the hunter walks up and lunges across it as before (risking the stun). Respect → the rules below. Test: `pressure roll → lunges across a live pallet (rng 0.1); respect roll (rng 0.9) → no lunge`.

Rules (spec «не рашити палети»), chase only, respect roll:
- Live pallets are blocked tiles (`isBlocked`) for the chase `findPath`, and straight moves/lunges whose segment `h → target` crosses a live `P` tile are not taken (use the path instead; no lunge).
- With a detour available the hunter takes it (Dijkstra cost from Task 2 already decides «walk around vs. break» for dropped pallets).
- No detour (blocked path is `null`) and the hunter is on the other side of the pallet line from the survivor (or on it): walk the normal path but stop before the body is within `PALLET_STUN_RADIUS + ENTITY_RADIUS` (Chebyshev) of the live pallet; wait there with `h.dir` turned toward the survivor. After `PALLET_RESPECT_TIME` of waiting, ignore liveness until the survivor leaves the pallet (resets `respectSince`). Same side as the survivor → no hold (the stun can't hit him, DBD 5.2.0).

- [ ] **Step 1: Failing tests:**
  - `pallet respect: detours instead of entering the stun zone` — loop with a `P` in one gap, survivor next to it on the far side → over 3 s the hunter is never within `PALLET_STUN_RADIUS` of the pallet and gets closer to the survivor via the other gap.
  - `pallet respect: no detour → waits, then commits` — corridor with only a `P`; hunter stops ≥ `PALLET_STUN_RADIUS + ENTITY_RADIUS` away for `PALLET_RESPECT_TIME` (±0.1 s), then passes the tile.
  - `pallet respect: survivor far from the pallet → walks through it` — survivor 3 tiles past the `P` → path goes over the `P` tile.
  - `pallet respect: no lunge across a live pallet` — survivor within `LUNGE_RANGE` across a live `P` → no `swing`/lunge.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** checks + pathsim green. **Step 5:** Commit `feat: hunter respects standing pallets`.

---

### Task 5: Facing, hearing in chase, light tricks on loops

**Files:**
- Modify: `src/config.js`, `src/hunter.js`, `src/game.js` (`spineChill` uses `face`), `src/render.js` (light cone `render.js:242-243` and the hunter body/weapon use `h.face`)
- Test: `tests/hunter.test.js`, `tests/game.test.js` (spine chill)

**Interfaces:**
- State: `h.face` (unit vector, created equal to `dir`), `h.trick` (`null | { kind: 'plain' | 'hide' | 'fake', since, alt? }`).
- Config: `CHASE_HEAR_RADIUS: 5`, `LOOP_RADIUS: 8` (path length to the survivor, tiles), `TRICKS: { plain: 0.4, hide: 0.3, fake: 0.3 }` (weights, rolled with `rng` in key order, cumulative), `FAKE_TIME: 2`, `FAKE_MAX_RATIO: 2.5`.

Rules:
- **Facing:** every tick `h.face = h.dir` unless a trick overrides it. `canSee`, the red light, the body and Spine Chill read `face`. Turning is instant.
- **Hearing (my call, needed so a turned-away hunter can still work a loop):** in chase, a survivor within `CHASE_HEAR_RADIUS` refreshes `lastSeen`/`lastSeenAt` without cone/LOS. Seeing (cone + LOS) is still required to start a chase and to lunge.
- **Loop situation:** chase, position known (seen or heard), `!canWalk(h, s)` and chase path length ≤ `LOOP_RADIUS`. Entering it rolls `h.trick` once; it lasts until the situation ends (direct walk possible, or survivor unknown for > 1 s), a stun/blind, or a hit/miss. `plain` = Tasks 2–4 as is.
- **hide:** `face = −(bearing to the survivor)` (light points away from him) while moving along the path. When `canWalk(h, s)` and `dist ≤ LUNGE_RANGE`: `face` → toward the survivor at once; the normal lunge check then fires.
- **fake** («показати світло з довгого боку»): `alt` = path to the aim with the first half of the shortest path's tiles blocked. No `alt`, or `alt.length > FAKE_MAX_RATIO × shortest.length` → behave as `plain`. Otherwise follow `alt` (face = movement, light visible) for up to `FAKE_TIME`; the moment `s.vault` starts → switch to `plain` (shortest path to `aimPoint` = landing spot, Task 3). After `FAKE_TIME` → `plain`.

- [ ] **Step 1: Failing tests** (pass an `rng` that forces the roll):
  - `face follows dir by default; canSee uses face`.
  - `hearing: in chase, a survivor behind a wall within CHASE_HEAR_RADIUS stays known; outside it the old CHASE_LOSE_TIME rule applies`.
  - `hide: light turned away until the ambush` — T-wall, survivor across: while `!canWalk`, `face·(s − h) < 0`; on clearing the corner within `LUNGE_RANGE` a lunge starts within 2 ticks.
  - `fake: starts on the long side, turns on the vault` — square loop with a window: first 0.5 s the hunter gets closer to `alt`'s 3rd tile and farther from the shortest path's 3rd tile; survivor starts a vault → within 0.2 s the hunter's velocity points toward `vault.to`.
  - `trick ends when the survivor runs into the open, and on stun` — `h.trick === null`, `face` = `dir` next tick.
  - `game.test.js`: Spine Chill follows `face`, not `dir`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** checks + pathsim green. Controller checks in the browser (`?debug`): light hidden on `hide`, light around the long side on `fake`; screenshots to the author.
- [ ] **Step 5:** Commit `feat: hunter light tricks on loops (hide, fake long side)`.

---

### Task 6: Cornering in the open

**Files:**
- Modify: `src/config.js`, `src/hunter.js` (`aimPoint` or the chase branch right after it)
- Test: `tests/hunter.test.js`

**Interfaces:**
- Config: `CUT_RADIUS: 8` (search for windows/standing pallets around the survivor), `CUT_OFFSET: 2` (tiles).

Rule (spec п. 5): chase, sees, `canWalk(h, s)` (no loop), `dist(h, s) > LUNGE_RANGE`, no trick active. `R` = nearest `W` or `P` tile centre to the survivor within `CUT_RADIUS` with `dist(s, R) ≥ 2`, reachable. Then `aim += unit(R − aim) × min(CUT_OFFSET, dist(aim, R) / 2)` — the hunter comes in from the resource's side, cutting the survivor off from it. No `R` → aim unchanged.

- [ ] **Step 1: Failing tests:**
  - `cornering: approaches from the window side` — open room, survivor in the middle, window 5 tiles east, hunter north → after 0.5 s hunter x has grown; same room without the window → x unchanged (±0.05).
  - `cornering: off within lunge range` — hunter within `LUNGE_RANGE` → aims at the survivor (lunge fires as before).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** checks + pathsim green. **Step 5:** Commit `feat: hunter cuts survivors off from windows and pallets`.

---

### Task 7: Vault gives no speed boost

**Execution order:** run right after Task 2 (before 3).

**Files:**
- Modify: `src/survivor.js` (`vaultPlan`)
- Test: `tests/survivor.test.js`

**Superseded by the author's clarification (spec п. 4, 3afd39f):** vault = approach `from → sill` at running speed (fast) / `max(current, walkSpeed)` (medium, slow) + crossing `sill → to` in exactly `VAULT_TIME_*`; `sillAt` replaces `VAULT_SNAP_FRAC`. The formula below is the old reading. Old: in `vaultPlan`, for `kind === 'fast'` (windows and dropped pallets): `time = max(VAULT_TIME_FAST, (|from − sill| + |sill − to|) / SURVIVOR_SPEED)`. Medium/slow unchanged. Haste (`hasteUntil`) does not shorten it. No new config.

- [ ] **Step 1: Failing tests:** `fast vault from the zone edge lasts path / SURVIVOR_SPEED` — survivor at depth 1.5 from a window running straight at it → `until − start ≈ 2.5 / SURVIVOR_SPEED` (±0.02); `fast vault pressed at the sill keeps VAULT_TIME_FAST` — depth 0.6 → `VAULT_TIME_FAST`; `the body never moves faster than SURVIVOR_SPEED during a fast vault` (sample positions each 0.02 s across the whole vault, max step / dt ≤ SURVIVOR_SPEED · 1.05 — if the sill-snap split (`VAULT_SNAP_FRAC`) breaks this, make the snap share proportional to the `from → sill` length for fast vaults).
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** all checks green. **Step 5:** Commit `fix: a fast vault moves no faster than running`.

---

### Task 8: Lunge ramp and window swings

**Execution order:** right after Task 7 (before 3).

**Files:**
- Modify: `src/config.js`, `src/hunter.js` (lunge branch, lunge start)
- Test: `tests/hunter.test.js`

**Interfaces:**
- Config: `LUNGE_RAMP_TIME: 0.3` (s from the current speed to `LUNGE_SPEED`; `LUNGE_TIME` stays 0.5), `WINDOW_SWING_EXTRA: 1.0` (tiles beyond `LUNGE_RANGE`), `WINDOW_SWING_CHANCE: 0.5`.
- State: `h.swingVault` (the survivor vault object last rolled for, so one roll per vault).

Rules (spec п. 1–2):
- Lunge acceleration = `(LUNGE_SPEED − HUNTER_SPEED) / LUNGE_RAMP_TIME` instead of instant (`stepToward`'s `accel` argument). Re-check `LUNGE_RANGE`: a survivor running straight away at `SURVIVOR_SPEED` from exactly `LUNGE_RANGE` must still be hit; if not, raise `LUNGE_RANGE` to the smallest 0.05-step that passes and update its comment.
- Window swing: survivor is in a window vault (`s.vault && !s.vault.pallet`), the hunter sees him, is not recovering, and `LUNGE_RANGE < dist ≤ LUNGE_RANGE + WINDOW_SWING_EXTRA` → roll `rng() < WINDOW_SWING_CHANCE` once for this vault; on success start a normal lunge (it hits or misses by the existing reach rule; a miss costs `MISS_RECOVERY`).

- [ ] **Step 1: Failing tests:** `lunge ramps up: speed after 0.1 s < LUNGE_SPEED, after LUNGE_RAMP_TIME ≈ LUNGE_SPEED`; `straight runner from LUNGE_RANGE is still hit`; `window swing: vaulting survivor just outside LUNGE_RANGE → lunge with rng 0.1, none with rng 0.9, one roll per vault`.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** checks + pathsim green. **Step 5:** Commit `feat: lunge ramps up; hunter swings at vaulting survivors`.

---

## After all tasks

Controller: one playtest in the browser (chase on T+L, shack, a pallet corridor), screenshots/short notes to the author, then a whole-branch review. Then the not-yet-done items from the handoff (time-log/diary lines for round 4 and this plan).
