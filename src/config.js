const PACE = 0.8; // one knob for the game tempo: every movement speed is scaled by it

export const CONFIG = {
  SURVIVOR_SPEED: 4.0 * PACE,
  SURVIVOR_WALK_SPEED: 2.0 * PACE,
  SURVIVOR_ACCEL_TIME: 0.4,
  SURVIVOR_STOP_TIME: 0.1,
  VAULT_FAST_SPEED_FRAC: 0.9,
  VAULT_MOMENTUM_TIME: 0.2, // s after a run stops (e.g. at the sill) that a fast vault still counts
  HUNTER_SPEED: 4.6 * PACE,
  EASY_SPEED_MULT: 0.92, // easy: he walks 8 % slower, still faster than a running survivor (0.85 was slower) (the lunge is untouched)
  EASY_PALLET_PRESSURE_BONUS: 0.15, // easy: likelier to press a standing pallet, so a drop stuns him more often
  EASY_HUNTER_DELAY: 45, // easy: s after the start before he exists on the map
  HUNTER_ACCEL_TIME: 0.25,
  FLICK_MIN_DEG: 30, // a turn wider than this is a flick: after HUNTER_REACTION, in FLICK_TIME (x2 for 180 deg), easing out
  FLICK_TIME: 0.12,
  FACE_FOLLOW: 10, // 1/s: smaller turns ease in like a hand on a mouse
  HASTE_MULT: 1.5, // 150 % (DBD Sprint Burst); runs and walks
  HASTE_TIME: 1.8,
  HIT_RECOVERY: 2.7,
  MISS_RECOVERY: 1.5,
  RECOVERY_SPEED_MULT: 0.25,
  VAULT_TIME_FAST: 0.5,
  VAULT_TIME_MEDIUM: 0.9,
  VAULT_TIME_SLOW: 1.5,
  VAULT_FAST_ANGLE_DEG: 60, // the game straightens the approach, so a run roughly at the window counts
  VAULT_FAST_RUNUP: 1.8, // tiles: run-up already run toward the window + the auto-approach to the sill (author: 1.0 was unfair to him)
  VAULT_NOISE_RADIUS: 12,
  VAULT_NOISE_ERROR: 1,
  VAULT_TIME_HUNTER: 1.7,
  VAULT_ZONE_DEPTH: 1.5, // vault zone: max distance from a window / dropped pallet along the crossing axis
  VAULT_ZONE_SIDE: 1.0, // ... and along the wall
  PALLET_GUARD: 0.4, // running at a standing pallet closer than this to its centre, space does not drop it (DBD: no prompt); farther it drops on your side
  PALLET_REACH: 1.0, // survivor within this of the tile centre can drop / vault it
  PALLET_STUN_RADIUS: 0.8, // hunter body overlap: tile half (0.5) + body radius (0.3), Chebyshev
  PALLET_DROP_TIME: 0.5, // the drop is an action; the tile falls and the stun lands at half of it
  PALLET_STUN_TIME: 2,
  PALLET_LINGER: 0.3, // after landing the stun zone stays live this long (once per drop)
  PALLET_BREAK_TIME: 2.34, // DBD
  PALLET_BREAK_KICKS: 3, // kicks (sound + animation) spread over the break, as in DBD
  PALLET_VAULT_TIME_FAST: 0.8, // survivor climbs a dropped pallet: slower than a window so a swing can land mid-vault; DBD 1.1 s is over a much wider pallet
  PALLET_VAULT_TIME_SLOW: 1.4,
  HUNTER_READ_DELAY: 0.4, // s: a side switch at a pallet takes reading, 0.4–0.6 s (simple moves keep HUNTER_REACTION)
  HUNTER_READ_SPREAD: 0.2,
  EASY_READ_BONUS: 0.15, // easy: he reads a switch this much slower
  EASY_HUNTER_REACTION: 0.3,
  MEDIUM_HUNTER_REACTION: 0.25,
  HUNTER_REACTION: 0.2, // s: he acts on the survivor as seen this long ago, like a human; hits use the real position
  PALLET_HOPS_TO_BREAK: 2, // the survivor hops the same dropped pallet this many times in a chase: he goes and breaks it (no infinite loop)
  PALLET_LOOP_REACH: 4, // the survivor this near a dropped pallet (far side) keeps the loop live: he breaks it; farther, he just chases
  PALLET_THREAT_RADIUS: 1.5, // survivor within this of a standing pallet makes it live: the chasing hunter respects it
  PALLET_DETOUR_MAX: 10, // tiles: a longer way round a live pallet is not taken, he waits at the stun edge
  PALLET_RESPECT_TIME: 3, // max wait at a live pallet with no detour
  PALLET_PRESSURE_CHANCE: 0.4, // per live pallet encounter: he rushes it anyway
  PALLET_IMPATIENCE: 0.15, // each side switch at the same pallet re-rolls, pressure this much likelier per switch
  PALLET_BAIT_CHANCE: 0.25, // per live pallet encounter: he feints at the stun edge, backing off and coming again, to waste the drop
  BAIT_BACK_TIME: 0.6, // s he steps back each feint
  CUT_RADIUS: 8, // chase in the open: windows/standing pallets this near the survivor are cut off
  CUT_HEADING_DEG: 45, // ...only one he runs at, within this course
  CUT_OFFSET: 2,
  GUESS_VAULT_CHANCE: 0.3, // hard: per run-up at a window he guesses the vault and goes to the landing
  GUESS_VAULT_RANGE: 4, // tiles from the window
  GUESS_VAULT_DEG: 30, // survivor's course off the window // tiles the aim shifts toward that resource
  WINDOW_VAULT_LIMIT: 3,
  WINDOW_VAULT_WINDOW: 60,
  WINDOW_LOCK_TIME: 30,
  GENS_REQUIRED: 3,
  GATE_OPEN_TIME: 10, // s of E held at a gate's lever; progress is kept when let go
  GATE_SLIDE_TIME: 2, // s the leaves take to part after the lever
  HATCH_GENS: 2, // fixed gens that open the hatch
  HATCH_JUMP_TIME: 0.8, // once the jump starts the escape is certain, a hit does not stop it
  HATCH_CLOSE_TIME: 1, // s the hunter takes to shut it: then the gates are powered and the collapse starts
  HATCH_HEAR_RADIUS: 6, // the open hatch hums this near
  ENDGAME_TIME: 120, // End Game Collapse: from the first opened gate, then lost
  MAX_HITS: 2,
  RUN_LOCK: 3,
  RUN_LOCK_TECH: 4.5,
  PERK_HASTE_TIME: 3,
  EXHAUSTION_TIME: 40,
  QUIET_VAULT_COOLDOWN: 30,
  SELF_HEAL_TIME: 20,
  SPINE_RADIUS: 24,
  SPINE_HALF_ANGLE_DEG: 30,
  QUIZ_EXTRA_TIME: 4,
  PERKS_PER_MATCH: 4,
  NOISE_DEDUP: 1,
  NOISE_ERROR: 3,
  NOISE_TRIES: 10,
  CHASE_LOSE_TIME: 8,
  CHASE_GIVE_UP: 80, // s of chase without a hit: he leaves to check generators, so one good looper can't stall the match
  EASY_CHASE_GIVE_UP: 60,
  CHASE_RESUME_WINDOW: 10, // s: a chase picked up again this soon after it ended keeps its give-up clock (author: else a 0.1 s break resets it)
  CHASE_GIVE_UP_IGNORE: 20, // s after giving up he ignores a survivor he sees...
  CHASE_GIVE_UP_NEAR: 2, // ...unless this close (tiles)
  CHASE_HEAR_RADIUS: 5, // in chase he hears a running survivor this close, through walls and behind his back
  CHASE_HEAR_WALK: 1.5, // ...a walking one only this close; one standing still not at all (author: ears were a wallhack)
  LOOP_RADIUS: 8, // chase path length (tiles) to an unreachable-in-line survivor that counts as a loop
  TRICKS: { plain: 0.7, hide: 0.3, fake: 0 }, // author: stop faking (fake kept in code, weight 0) // loop trick weights, rolled once per loop
  DOUBLE_BACK_COOLDOWN: 4, // s after a double-back on a loop (a fake turned, a bet against the run) before the next may come (author: he mindgamed himself, no commitment)
  GUESS_FOLLOW_CHANCE: 0.65, // round a loop he bets on the side the survivor runs to; else he double-thinks the other way
  WG_NEAR: 1.6, // tiles: a survivor this close to a window, a wall between them, makes the window 50/50 (medium/hard)
  HUNTER_VAULT_AVOID: 6, // tiles a window vault costs him extra in a chase: he goes round unless that is far longer
  WG_SPOT: 1.5, // tiles off the landing (on his side) where an intercepting hunter waits for the vault: inside lunge range
  WG_INTERCEPT_CHANCE: 0.4, WG_FAKE_CHANCE: 0.3, // a 50/50 with the survivor holding: intercept, fake, else rush (my numbers; author: the fake shows the rush with the light)
  WG_FAKE_STEP: 0.75, WG_FAKE_TIME: 1.5, // tiles he walks the rush way in a fake, s it lasts before it turns into the rush
  WG_COMMIT: 3, // s a 50/50 pick holds at most (the play ends sooner if the survivor gets away from that window)
  PRESS_LOOK: 4, PRESS_DIST: 1.5, // tiles: by a window he reads the survivor's free way out this far and closes in from that side, this far off him
  PRESS_DETOUR: 6, // tiles: the way round to the open side may be this much longer than the straight one, else he comes the short way
  ROUTE_HOLD: 1, // s: once he switched the side he goes round, no switch back within this (author: the way flickered, he stood shaking)
  ROUTE_VIA: 4, ROUTE_MARGIN: 3, // chase: a tile this far along his way marks the side he goes round; a way round the other side must be this many tiles shorter to make him switch
  CATCH_ERR: 0.1, // medium/hard judge by eye whether they reach the survivor before he is safe at a window/pallet: their own time off by up to this, either way
  WG_MARGIN: 2, // tiles: rush and intercept paths within this of each other: he commits to one at once
  GUESS_LEAD: 1, // s ahead (or behind) the survivor his bet aims at
  FAKE_TIME: 2, // max time he shows the light on the long side
  FAKE_MAX_RATIO: 2.5, // long side longer than this x the short one: no fake
  MAX_BREAKS: 2,
  GEN_STAGES: 3,
  TEAM_STAGE_TIME: 25, // s of chase per teammate stage: 3 stages in a full 80 s chase (author, 2026-11-29)
  TEAM_SHOW_TIME: 3,
  REGRESS_INTERVAL: 20,
  RUN_TIMEOUT_MS: 3000,
  VIEW_RANGE: 10,
  VIEW_CONE_DEG: 120, // author: a human sees ~120° clearly; 90 (a DBD screen) left him too blind at the sides
  RUN_NOISE_RADIUS: 1.6, // DBD: footsteps are heard only right next to you (was 8)
  RUN_NOISE_ERROR: 0.4,
  QUIZ_CHANCE_PER_SEC: 1 / 30,
  QUIZ_TIME: 8,
  LUNGE_RANGE: 2.3 * PACE, // the lunge closes (LUNGE_SPEED - SURVIVOR_SPEED) * LUNGE_TIME, so its start scales with PACE or a straight runner can never be hit (hit needs <= 1.0)
  LUNGE_SPEED: 6.9 * PACE,
  LUNGE_TIME: 0.7, // with the 0.5 s ramp: hits a straight or 20°-off runner from LUNGE_RANGE, misses a hasted one
  LUNGE_TURN_DEG: 360, // deg/s medium/hard swing the lunge round at full speed (author: he flew past my juke; a hand on the mouse)
  LUNGE_RAMP_TIME: 0.5, // s from the speed he had to LUNGE_SPEED (author: 0.3 felt like a jolt)
  INTERCEPT_LEAD: 0.8, // max s he aims ahead of a running survivor
  WINDOW_SWING_EXTRA: 1.0, // tiles beyond LUNGE_RANGE where he may swing at a vaulting survivor
  WINDOW_SWING_CHANCE: 0.5,
  SWING_TIME: 0.25,
  ATTACK_HIT_RANGE: 1.3, // centre to centre (author: in DBD the blow is not small); the drawn sweep reaches just as far
  WINDOW_REACH: 0.4, // extra reach over a 1-tile window or dropped pallet: the total stays 1.7 as before
  PATH_LOOKAHEAD: 8,
  SEARCH_AHEAD: 4,
  SEARCH_COVER_RADIUS: 6,
  SEARCH_COVERS: 2,
  SEARCH_LOOK: 1.5,
  SEARCH_TIME: 12,
  TILE_PX: 40, // canvas 960x640 shows 24x16 tiles
  ENTITY_RADIUS: 0.3,
  DOORWAY_EXTRA: 0.2, // a 'd' doorway is this much wider than a pallet gap (1 tile)
  WALL_STUB: 0.3, // tiles: map 'e' = a wall end this long off its '#' neighbour (a full end reaches 0.5 + WALL_THICKNESS / 2)
  WALL_THICKNESS: 0.4, // walls, window and dropped-pallet bands are this thick (tile = 1)
  BLOOD_INTERVAL: 1,
  BLOOD_FADE: 20,
  SCRATCH_STEP: 0.5, SCRATCH_LIFE: 10, SCRATCH_LIGHT_FOOT: 5, SCRATCH_FADE_MIN: 0.4, SCRATCH_LINES: 12, SCRATCH_WIDTH: 1.2, PATHFINDER_WALK_MULT: 1.2,
  MOAN_MIN: 3,
  MOAN_MAX: 5,
  MOAN_NOISE_RADIUS: 6,
  MOAN_NOISE_ERROR: 2, // tiles: a moan gives the way, not the spot (author: ears too exact)
  LOCKER_ENTER_SLOW: 1, LOCKER_ENTER_FAST: 0.5, LOCKER_EXIT: 0.5, LOCKER_EXIT_FAST: 0.3, // s; a run-in or Shift+E out is loud: the hunter hears the exact spot
  LOCKER_SEARCH_TIME: 1, // s the hunter takes to open a locker
  LOCKER_SEARCH_RADIUS: 10,
  LOCKER_MOAN_MULT: 0.5, // a moan from inside is muffled
  LOCKER_W: 0.9, LOCKER_D: 0.5, // cabinet along the wall x deep (author: a long narrow box, not a square); its back at the wall band
  CHEST_TIME: 3,
  CHEST_REACH: 1.0,
  GEN_REACH: 1.2, // E opens a generator this near (centre to body)
  HEAL_TIME: [10, 8.5, 7], // by item rarity
  ITEMS: ['medkit', 'flashlight', 'toolbox'],
  ITEM_RARITY_ODDS: [0.6, 0.3, 0.1],
  TREASURE_RARITY_ODDS: [0.25, 0.4, 0.35],
  ITEM_CHARGES: { medkit: [1, 1, 1], flashlight: [8, 10, 12], toolbox: [3, 4, 5] }, // by rarity; flashlight: battery in seconds of light (DBD), spent while it is on
  FLASH_RANGE: 5.2, // +30 % (author, playtest)
  FLASH_HALF_ANGLE_DEG: 30,
  FLASH_BLIND_AFTER: 1,
  FLASH_NARROW_HALF_ANGLE_DEG: 6, // the beam narrows to this while on his face, then flashes
  FLASH_BURST_TIME: 0.2,
  CHASE_MUSIC_KEEP: 8, // tiles: chase music fades only once the survivor is this far from a hunter who stopped chasing
  FLASH_DECAY: 0.5, // progress lost per s while the beam is off his face (it regresses, no reset)
  FLASH_FACE_HALF_ANGLE_DEG: 60, // the beam must catch his face: he looks this near toward the survivor
  LOOK_AWAY_REACTION: [Infinity, 0.5, 0.3], // s of beam in the face before he turns away, by h.blindSkill: easy never; medium/hard always, only reaction differs (author: any player does it)
  LOOK_AWAY_TIME: 0.8,
  FLASH_LUNGE_AT: 0.5, // ...but only once the blind is this far along (author: players swing when nearly blinded, a flick must not bait it)
  FLASH_LUNGE_EXTRA: 1, // tiles: a light in his face, medium/hard lunge from this much farther (a player swings at the flashlighter)
  FLASH_BLIND_TIME: [2.5, 2.5, 2.9],
  // blind, by h.blindSkill (easy, medium, hard): like a human who lost sight, not a statue
  BLIND_TOWARD_CHANCE: [0.5, 0.7, 0.8], // author: blind he must be able to guess wrong // gropes where the survivor ran, else a random way
  BLIND_SPEED_MULT: [0.5, 1, 1], // DBD: blindness does not slow him; only easy gropes slower
  BLIND_USES_EARS: [false, true, true], // the light does not dull hearing: easy (a weak player) just ignores it while blind
  BLIND_HEAR_STEPS: [0, 2, 3], // tiles: quiet steps of a moving survivor he hears
  BLIND_HEAR_ERROR: 2, // tiles: blind, he hears steps only roughly (a guide, not anti-blind)
  BLIND_HEAR_EVERY: 0.5, // s between his reads of the steps, like a human listening
  BLIND_SURE_GAP: 0.6, BLIND_SURE_DIST: 1.5, // s, tiles: he swings blind only after two sounds this close in time and place (author: unsure, he does not always swing)
  BLIND_SWING: [false, false, true],
  BLIND_CLEAR_FROM: 0.75, // the white screen starts to clear only after this share of the blindness (author: he hit too soon, seeing through it)
  BLIND_RISK: 0.3, // hard: chance he takes the risk and swings at a sound he is sure of (one decision per blindness); a dim picture he always swings at // hard: lunges at a sound in LUNGE_RANGE
  VISION_RADIUS: 10,
  VISION_RAYS: 360,
  VISION_PEEK: 0.7, // eye points around the body for corner peeking
  TERROR_RADIUS: 16,
  HEARTBEAT_SLOW: 1.2,
  HEARTBEAT_FAST: 0.4,
  MASTER_VOLUME: 0.5,
  HUNTER_LIGHT_SPREAD_DEG: 40,
  HUNTER_LIGHT_MULT: 1.54, // light length = LUNGE_RANGE x this (author: a bit longer than the lunge, it fades out at the tip; +10 % after playtest)
};
