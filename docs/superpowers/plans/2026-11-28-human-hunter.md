# Human-like fair hunter — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** the bot hunter plays like a fair human DBD killer: breaks dropped pallets instead of looping forever, can hit a survivor mid pallet-vault, reacts 0.2 s late, mind-games at pallets (bait, guess the side), and runs to where the survivor should be after losing sight.

**Architecture:** all hunter logic stays in `src/hunter.js` (`updateHunter`); the survivor's pallet vault time lives in `src/survivor.js` `vaultPlan`; numbers in `src/config.js`. The 0.2 s delay is a snapshot ring kept on the hunter object, so `game.js` and tests keep passing `world.survivor` unchanged.

**Tech Stack:** plain ES modules, `node --test`.

**Spec:** `docs/superpowers/specs/2026-11-27-code-horror-design.md`, section «Мисливець як людина й чесний (автор, 2026-11-28)» (pp. 1–5). Later spec sections win over earlier ones.

## Global Constraints

- `PALLET_BREAK_TIME` 2.34; `PALLET_VAULT_TIME_FAST` 1.1; `PALLET_VAULT_TIME_SLOW` 2.0; window vault times unchanged (0.5 / 0.9 / 1.5, hunter 1.7).
- `HUNTER_REACTION` 0.2; `PALLET_BAIT_CHANCE` 0.25; `GUESS_FOLLOW_CHANCE` 0.65. Each new constant gets a one-line comment in `config.js` like its neighbours.
- A hit is judged on the survivor's real position, never on the delayed snapshot.
- Every hunter random choice goes through the `rng` passed to `updateHunter` (tests control it).
- Commit only your own paths: `git commit -m "..." -- <paths>`; never `git add .`/`-A`/`-N`. Trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- After hunter-movement changes run `node tools/pathsim.mjs 0 47 0 15` and `node tools/pathsim.mjs 0 47 16 31` (~10 min each, in parallel): expect `fails 0`.

## Review Focus

1. Survivor hops a dropped pallet back and forth next to a window (map pallet (25,20) + window (28,17); pallet (26,3) + window (25,6)): the hunter must break the pallet within one or two hops, never loop via the window (Task 2 test).
2. Survivor standing right at the pallet the hunter is next to, within swing reach over it: he swings, he does not start breaking (Task 2 test).
3. Reaction delay must not make the hunter swing at empty air where the survivor was 0.2 s ago and score a hit: hits use the real position (Task 3 test).
4. Bait must never walk him into the stun zone (Task 4 test), and a pallet dropped while he baits stuns nobody and costs the survivor the pallet.
5. Prediction after losing sight must not aim through walls: the predicted point is clipped to walkable floor from the last seen point (Task 5 test).

---

### Task 1: Pallet numbers and slower pallet vault

**Files:** Modify `src/config.js`, `src/survivor.js:39-40`; Test `tests/pallets.test.js:75,81`, `tests/survivor.test.js`.

- [ ] **Step 1:** In `tests/pallets.test.js` change the fast/slow pallet-vault assertions (lines 75, 81) to `CONFIG.PALLET_VAULT_TIME_FAST` / `CONFIG.PALLET_VAULT_TIME_SLOW`, and add `assert.equal(CONFIG.PALLET_VAULT_TIME_FAST, 1.1); assert.equal(CONFIG.PALLET_VAULT_TIME_SLOW, 2); assert.equal(CONFIG.PALLET_BREAK_TIME, 2.34);` to that test.
- [ ] **Step 2:** `node --test tests/pallets.test.js` → FAIL (undefined constants).
- [ ] **Step 3:** Add the two constants and set `PALLET_BREAK_TIME: 2.34` in `config.js`; in `vaultPlan` pick `PALLET_VAULT_TIME_*` when `pal`, window times otherwise.
- [ ] **Step 4:** `node --test` → all pass (window-vault tests untouched).
- [ ] **Step 5:** Commit `feat: pallet vault is a climb (1.1 / 2 s), break 2.34 s, as in DBD`.

### Task 2: He breaks a dropped pallet instead of looping

**Files:** Modify `src/hunter.js` (chase branch of `update`, after the swing check, before `stepToward`/`advance`); Test `tests/hunter.test.js`.

**Interfaces:** emits the existing `{ type: 'palletBreak', x, y }` via the existing `h.breaking = { x, y, until }`.

Rule: in chase, not swinging, if a `'D'` tile's centre is within 1.05 of the hunter (he is beside it, not on it) and the survivor (as he perceives him) is on the other side of that pallet along its crossing axis (`isHoriz` → x axis, else y), set `h.breaking` for that tile — even when `findPath` would go round. Hold the swing check first, so a survivor in reach over the pallet gets swung at.

- [ ] **Step 1: Tests** (use `run`/`mk` helpers of `tests/hunter.test.js`, set `h.state = 'chase'`, `lastSeen`, `face` toward the survivor):
  - `breaks a dropped pallet beside him rather than walking round through a window`: map with a horizontal wall line holding a `D` and a window 3 tiles along it; hunter 1 tile above the `D`, survivor 3 tiles below it; within 3 s a `palletBreak` event at the `D` centre and no `hunterVault`.
  - `swings over the pallet when the survivor is in reach, does not break`: survivor 1.2 below the `D`; first event is `hit` or `miss`, no `palletBreak` before it.
- [ ] **Step 2:** run → first FAILS (he vaults the window).
- [ ] **Step 3:** implement the rule.
- [ ] **Step 4:** `node --test` all pass; pathsim both halves `fails 0`.
- [ ] **Step 5:** Commit `fix: hunter breaks a dropped pallet next to him instead of looping round`.

### Task 3: 0.2 s reaction

**Files:** Modify `src/hunter.js` (`updateHunter`, lunge branch), `src/config.js`; Test `tests/hunter.test.js`, other suites only where they break.

**Interfaces:** `updateHunter(h, world, now, dt, rng)` unchanged. Inside: push `{ t: now, s: { ...world.survivor } }` to `h.seen` (drop entries older than `HUNTER_REACTION + 0.5`), take the newest entry with `t <= now - CONFIG.HUNTER_REACTION` (the oldest if none) and run `look`/`update` with `{ ...world, survivor: thatSnapshot, survivorNow: world.survivor }`. In the lunge branch the hit test (`dist`, `hasLineOfSight`, `over`) uses `world.survivorNow`; lunge steering keeps the delayed survivor (he swings where he saw you). Shallow copy keeps `vault` object identity (`h.swingVault !== v` still works).

- [ ] **Step 1: Tests:**
  - `reacts 0.2 s late: a survivor stepping into view is chased only after HUNTER_REACTION`: hunter patrolling, survivor appears in his cone at t0; `h.state` stays non-chase for ticks before `t0 + 0.2`, becomes `'chase'` by `t0 + 0.25`.
  - `a hit is judged on the real position`: hunter lunging at a delayed snapshot that is in reach while the real survivor is 2 tiles further → event `miss`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement. Existing tests that assume instant reaction: set `CONFIG.HUNTER_REACTION = 0` at the top of that test file (each file is its own process) — only for files that fail and only after checking the failure is a timing shift, not a real regression; say which in the report.
- [ ] **Step 4:** `node --test` all pass; pathsim `fails 0`.
- [ ] **Step 5:** Commit `feat: hunter reacts 0.2 s late; hits judged on the real position`.

### Task 4: Pallet mind games — bait and guessing the side

**Files:** Modify `src/hunter.js` (`livePallet`, `trick`, chase goal), `src/config.js`; Test `tests/hunter.test.js`.

**Interfaces:** `h.palletRoll = { key, kind }` with `kind` ∈ `'pressure' | 'respect' | 'bait'` (replaces `pressure: bool`): one `rng()` roll per pallet encounter — `< PALLET_PRESSURE_CHANCE` pressure, `< PALLET_PRESSURE_CHANCE + PALLET_BAIT_CHANCE` bait, else respect. `h.guess = { follow: bool }` rolled once with the loop trick (`rng() < GUESS_FOLLOW_CHANCE`), cleared with `h.trick`.

- Bait: like respect he never enters the stun zone (Chebyshev `PALLET_STUN_RADIUS + ENTITY_RADIUS`), but on reaching its edge he backs off ~1.5 tiles on his side for `BAIT_BACK_TIME` (0.6 s, config), then comes to the edge again; after `PALLET_RESPECT_TIME` total he pressures. A pallet dropped while he is outside the zone just lands (no stun).
- Guess: while a `plain` loop trick is active and he cannot walk straight to the survivor, his goal is the survivor's perceived position plus perceived velocity × `GUESS_LEAD` (1 s, config; clipped to walkable floor like `aimPoint`) when `follow`, minus it when not — he meets you from the side he bets on. `hide` and `fake` keep their own behaviour.

- [ ] **Step 1: Tests** (rng sequences via a queue `const q = [...]; rng = () => q.shift() ?? 0.5`):
  - `bait: approaches to the stun edge, backs off, comes back, never inside`: over 3 s his Chebyshev distance to the pallet stays ≥ the stun radius, dips to within 0.2 of it at least twice, and rises ≥ 1 above it in between.
  - `bait: after PALLET_RESPECT_TIME he pressures` (enters the zone).
  - `guess follow vs opposite: around a block loop, follow heads toward s + v·GUESS_LEAD, opposite toward s − v·GUESS_LEAD` (compare which side of the block he is on after 1 s).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement; update the existing pressure-roll tests to the new `kind` field.
- [ ] **Step 4:** `node --test` all pass; pathsim `fails 0`.
- [ ] **Step 5:** Commit `feat: hunter baits pallets and guesses the loop side`.

### Task 5: Run to where the survivor should be after losing sight

**Files:** Modify `src/hunter.js` (chase goal when `!known`); Test `tests/hunter.test.js`.

Goal when not seen/heard: from `h.lastSeen` step along `h.lastSeenDir` by `SURVIVOR_SPEED × (now − lastSeenAt)`, capped at `SEARCH_AHEAD`, stopping at the last point `canWalk` reaches from `lastSeen` (same walk as `startSearch`'s `ahead`). No `lastSeenDir` → `lastSeen`.

- [ ] **Step 1: Tests:**
  - `lost sight: heads past the corner where the survivor ran, not to the last seen point`: survivor seen running +x then gone behind a wall; 1 s later the hunter's goal (`h.path` end or position trend) is ≥ 2 tiles past `lastSeen` along +x.
  - `prediction stops at a wall`: survivor seen running into a dead end 1 tile from a wall → predicted goal stays on the near side.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** implement.
- [ ] **Step 4:** `node --test` all pass; pathsim `fails 0`.
- [ ] **Step 5:** Commit `feat: hunter runs to where the survivor should be after losing sight`.
