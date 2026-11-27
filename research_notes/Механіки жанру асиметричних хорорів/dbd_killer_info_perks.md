# Dead by Daylight: killer side, information systems, perks/loadouts, balance, bots

(Research date 2026-11-27. BHVR forums returned HTTP 503 on several fetches, so primary dev updates were mostly not read; wiki.gg and search-snippet sources dominate. Wiki.gg is community-maintained.)

## 1. Killer core loop and movement values

### Takeaway
Killer loop = patrol generators, locate via info cues, chase, hit twice to down, carry, hook. Base speeds are 4.6 m/s (115%) or 4.4 m/s (110%); lunge briefly boosts to ~6.9 m/s; a hit costs a 2.7 s recovery, a miss 1.5 s, which is the main tempo lever of a chase.

### Cited Findings
- Killers patrol the map, chase and injure Survivors, and carry them to a Hook to be sacrificed to the Entity. Roster: 45 Killers (25 original, 20 licensed); each has a unique Power. — [Killer wiki](https://deadbydaylight.wiki.gg/wiki/Killer)
- Base speeds: 4.6 m/s (115%) for most; 4.4 m/s (110%) for others (Hag, Huntress, Spirit); Nurse 3.85 m/s; Krasue 4.6/4.8 m/s by form. — [Terror Radius wiki](https://deadbydaylight.wiki.gg/wiki/Terror_Radius)
- Lunge: temporary speed multiplier so lunge speed is about 6.9 m/s regardless of base (x1.5 for 4.6, x1.568 for 4.4, x1.79 for Nurse); momentum must build before lunging. — [Basic Attack wiki](https://deadbydaylight.wiki.gg/wiki/Basic_Attack)
- Attack recovery: successful hit 2.7 s; missed attack 1.5 s; obstructed hit 1.5 s. Quick Attack is the only attack usable while carrying. — [Basic Attack wiki](https://deadbydaylight.wiki.gg/wiki/Basic_Attack)
- Pallet: Killer caught in the area when dropped is stunned 2 s (applies at about 50% of the drop, so edge positions can dodge it). Killer breaks a dropped pallet in 2.34 s (chainsaws ~1 s). Only Survivors can drop pallets; Killers can't interact with upright ones. Fast vault 1.1 s but loud; slow vault 2 s and quiet. — [Pallet wiki](https://deadbydaylight.wiki.gg/wiki/Pallet)
- Perks scale the loop: Brutal Strength +10/15/20% pallet/wall/generator break speed; Enduring -40/45/50% stun time; Agitation +14/16/18% carry speed (and bigger TR while carrying). — [Killer wiki](https://deadbydaylight.wiki.gg/wiki/Killer)
- Power examples named on the wiki: placed traps (Trapper Bear Traps), chainsaw dash (Hillbilly), projectile (Huntress Hatchets), dream-state (Nightmare Dream Demon). Others appear in the TR/Undetectable lists: Wraith cloak (Spirit World), Nurse blink, Hag teleport/Phantasm, Ghost Face stealth, Legion Feral Frenzy, Demogorgon portals, and fake-TR tools on Doctor/Singularity/Unknown/Animatronic/Slasher. — [Killer wiki](https://deadbydaylight.wiki.gg/wiki/Killer), [Terror Radius wiki](https://deadbydaylight.wiki.gg/wiki/Terror_Radius)

### Inferences
- Usable taxonomy for the designer: (a) baseline attackers, (b) mobility (blink/teleport/dash), (c) stealth/Undetectable, (d) ranged/projectile, (e) map control (traps, deployables), (f) information spoofing (fake TR/Red Stain), (g) form-switch. This is my grouping, not a BHVR classification.

### Gaps
- Breakable wall break time, carry speed (commonly cited 3.9 m/s, unverified here), hook/pick-up times, generator repair time (commonly 80 s), survivor base speed (4.0 m/s implied by 115%/110%) were not retrieved with a source.

## 2. Information systems (who learns what)

### Takeaway
Survivors get proximity audio/visual cues about the killer (Terror Radius heartbeat, music layers, optional Visual TR, Red Stain, Lullaby). Killers get trails (Scratch Marks, blood pools), loud noise notifications with exact range tables, and aura reading via perks/powers. Most cues are suppressible by perks, so information is traded against loadout slots and risk.

### Cited Findings
- Terror Radius: heartbeat (louder/faster closer) plus 4 music layers (layers 1-3 split radius into three equal bands; layer 4 = chase music replaces layer 3 in chase; Legion Mix Tape adds layers 5-6). Original rule: 4.6 m/s killers 32 m, 4.4 m/s killers 24 m; many exceptions: Huntress 20 m (Lullaby 45 m), Hillbilly/Blight/Mastermind/Ghoul 40 m, Wesker 40 m. — [Terror Radius wiki](https://deadbydaylight.wiki.gg/wiki/Terror_Radius); [PCGamesN](https://www.pcgamesn.com/dead-by-daylight/wesker-terror-radius-resident-evil)
- Visual TR accessibility option shows a beating heart on the Survivor's chest, even inside lockers. — [Terror Radius wiki](https://deadbydaylight.wiki.gg/wiki/Terror_Radius)
- Lullabies: usually fixed range, non-directional, ignore TR modifiers and Undetectable (exceptions Onryo directional, Dark Lord variable). Fake TRs sound identical to real ones but have fixed range and don't charge Diversion/Stake Out tokens. — [Terror Radius wiki](https://deadbydaylight.wiki.gg/wiki/Terror_Radius)
- Undetectable hides TR (and often Red Stain); granted by powers and perks; durations add-on dependent (e.g. 9.6 s, 25 s). Red Stain is a visual cue that the Killer is close; Ghost Soot suppresses TR and Red Stain 6 s after uncloaking. — [Terror Radius wiki](https://deadbydaylight.wiki.gg/wiki/Terror_Radius)
- Scratch Marks: made by running or sprinting above 60% of default speed; Killer sees them always; survivors don't see their own; default lifetime 10 s (1 s ramp, 8 s hold, 1 s fade); can appear on walls/trees; 8.2.0 improved visibility; 9.3.0 added opt-in colour customisation. Pools of Blood are suppressed by perks (Babysitter, Low Profile, Lucky Break, Deception...). — [Scratch Marks wiki](https://deadbydaylight.wiki.gg/wiki/Scratch_Marks)
- Loud Noise Notification ranges: failed generator skill check, generator completed, hook rescue/escape, hook sabotage, exit gates powered, bear trap disarmed, Diversion pebble = unlimited; failed healing skill check 64 m; pallet dropped 48 m; rushed window vault 48 m; rushed locker enter/exit 48 m; 1 s buffer between repeats. Counter perks: Technician, Quick & Quiet, Cut Loose, Bite the Bullet; Deception fakes a notification. — [Loud Noise Notification wiki](https://deadbydaylight.wiki.gg/wiki/Loud_Noise_Notification)
- Auras: Aura-Reveal (continuous, through walls), Location-Reveal "flare-ups" (snapshot, always with a Loud Noise Notification), Highlighting (outline, blocked by solids; used by Killer Instinct). Colours: red = primary objective (generators/hooks for Killers), yellow = allies/recently worked gens, pink = killer (for Survivors), white = objects. A Survivor in a locker can't be read. — [Aura wiki](https://deadbydaylight.wiki.gg/wiki/Aura)
- Killer Instinct appears only as a Highlighting source on fetched pages; no standalone definition found. Aura-reading killer perks cited: Nurse's Calling, Deerstalker, Bitter Murmur. — [Aura wiki](https://deadbydaylight.wiki.gg/wiki/Aura), [Killer wiki](https://deadbydaylight.wiki.gg/wiki/Killer)

### Inferences
- Pattern: survivors get continuous proximity info for free; the Killer gets event-based and trail-based info, paid for by survivor risk (rushing = noise, failed check = global ping).
- For a BOT hunter: TR/Lullaby/noise tables map directly to perception rules (use the ranges above); scratch marks as a decaying breadcrumb (10 s, speed-gated).

### Gaps
- Exact Red Stain geometry/range, Killer Instinct standard definition, blood-pool timing, noise durations: not found.

## 3. Perks, loadouts, items

### Takeaway
4 perk slots, 3 tiers, perks come from the Bloodweb. 336 perks listed (182 survivor, 154 killer). Iconic survivor perks were repeatedly reshaped to curb meta dominance; anti-camp/anti-tunnel perks are explicit counterplay tools.

### Cited Findings
- 4 perk slots (1 unlocked at start, others at Bloodweb levels 5/10/15 per wiki; may be outdated after progression changes). Tiers I-III = Uncommon/Rare/Very Rare. Unique perks (3 per character) shared via Prestige (6.1.0 rework) or weekly Shrine of Secrets (Iridescent Shards); 36 General perks. Classes: Boon, Hex, Invocation, Obsession, Scourge Hook, Teamwork. — [Perks wiki](https://deadbydaylight.wiki.gg/wiki/Perks)
- Dead Hard: originally a dash with 0.5 s damage immunity; reworked in 6.1.0 into 0.5 s Endurance (no dash); nerfed in 6.7.0 to require an unhook to activate and limited to 2 uses per trial; Exhausted 60/50/40 s. — [Dead Hard wiki](https://deadbydaylight.wiki.gg/wiki/Dead_Hard)
- Decisive Strike: stun history 3 -> 5 -> 3 -> 5 -> 4 s over patches; now 40/50/60 s after unhook, skill check when grabbed, 4 s Killer stun, deactivates on exit-gate power or Conspicuous Action. In 9.4.0 (January 2026, after the Halloween chapter left) renamed Will to Live as a General perk; Laurie Strode keeps the original for CHAPTER 2 owners. FLAG: recent change. — [Decisive Strike wiki](https://deadbydaylight.wiki.gg/wiki/Decisive_Strike)
- 2022 Mid-Chapter perk overhaul was motivated by kill rates lower than expected; most-used perks (Dead Hard, No One Escapes Death, Barbecue & Chili) were reworked. A dev comment: Borrowed Time and Decisive Strike are popular because they give counterplay against a camping Killer. — [dbltap](https://dbltap.com/posts/dead-by-daylight-meta-perk-changes-revealed-01g66b0c9v0c); [Mid Chapter dev update thread](https://forums.bhvr.com/dead-by-daylight/discussion/281978/mid-chapter-developer-update-discussion) (search snippets)
- May 2025 dev update: values adjusted on perks with low pick/kill rates (small buffs). 9.3.0 (Nov 2025): anti-facecamp base fill rate reduced and Killer proximity time added as a modifier; Mindbreaker returns. — [Dev Update May 2025](https://forums.bhvr.com/dead-by-daylight/discussion/446022/), [Sixth Axis](https://www.thesixthaxis.com/2025/11/25/dead-by-daylight-update-9-3-0-out-now-mindbreaker-perk-is-back/) (search snippets)

### Inferences
- Recurring principle: perks that remove loss (Dead Hard, DS) get usage conditions (unhook required, deactivation on conspicuous actions, shared Exhausted cooldown) to stop them becoming free shields. Useful for the survivor perk system: limited uses, shared cooldown, conditional activation windows.

### Gaps
- Sprint Burst, Lithe, Self-Care, Adrenaline, Borrowed Time, Kindred: current values not retrieved.
- Items (toolbox, medkit, flashlight, map, key), add-ons, offerings: no sourced details gathered. The 2025 Bloodweb/progression rework appears only in headlines (mein-mmo), not read.
- No explicit BHVR perk-design manifesto found; only inference from patch reasoning.

## 4. Balance philosophy, stats, matchmaking

### Takeaway
BHVR publishes periodic stats (kill/escape rates, high-MMR split). No primary source found stating a numeric target; the community ~60% kill rate is plausible against 2025 numbers but unconfirmed.

### Cited Findings
- BHVR Jan-Mar 2025 stats: about 41% overall escape rate, 42% at high MMR; coordinated groups at high MMR escaped most. — [BHVR stats](https://forums.bhvr.com/dead-by-daylight/kb/articles/503-stats-january-march-2025) (search snippet only; page returned 503)
- Kill rate = share of the four Survivors killed (one death = 25%). Community reading of BHVR's chart: roughly 58-63% in 2025; a third-party blog cites about 59.7% kill / 40.0% escape (unverified). — [Timesaver](https://timesaver.gg/blog/dbd-kill-rates-pick-rates-stats); [BHVR forum thread](https://forums.bhvr.com/dead-by-daylight/discussion/comment/4015896)
- A forum thread titled "How was kill rate of 53% 'below our expectations'?" shows BHVR treated the low 50s as too low (target implied above that). — [BHVR forum](https://forums.bhvr.com/dead-by-daylight/discussion/346846/how-was-kill-rate-of-53-below-our-expectations/p2)
- MMR: hidden rating since 8 Sept 2021 (replaced Grades). Survivors share one MMR; each Killer has its own, with best-killer rubberbanding. Survivor: exit-gate escape = win, hatch = draw, death = loss; objectives ignored. Killer: 0-1 kills loss, 2 draw, 3-4 win. Trial weight capped at 10 min; grouped survivors share outcome effects (6.4.0). — [MMR wiki](https://deadbydaylight.wiki.gg/wiki/Skill-Based_Matchmaking_Rating)
- BHVR Discord says patch 10.1.0 introduced a new MMR system (formula not read). FLAG: recent change. — [Discord announcement](https://discord.com/announcements/538844350856298526/1554493808513777708)
- BHVR forums scheduled to close 1 Nov 2026 per search summary, so links may rot. — [BHVR forum](https://forums.bhvr.com/dead-by-daylight/discussion/179551/bhvr-can-you-explain)

### Inferences
- MMR's "3-4 kills = killer win" fits a ~60% kill-rate goal (average 2.4 kills/match).
- Balance is measured via per-killer and per-perk pick/kill/escape rates, split by MMR bracket.

### Gaps
- No official numeric target; label 60% as community/inferred. 2026 stats not verified. 10.1.0 MMR formula not read.

## 5. Bots

### Takeaway
Survivor bots started in the tutorial, reached custom games in 6.4.0, and since 7.1.0 replace disconnected Survivors in ranked. Killer bots are limited (tutorial Trapper; five killers for 2v8 disconnects since 8.1.0). Bots are deliberately imperfect and gradually humanized.

### Cited Findings
- Bots began as scripted AI in the reworked tutorial plus hidden "secret bot matches" for new players; custom-game Survivor bots since 6.4.0 (host picks character, perks, items, add-ons, offerings; some unlockables unsupported). — [Bots wiki](https://deadbydaylight.wiki.gg/wiki/Bots)
- Improvements: looping, pallet use, healing, rescues; skill check rework 7.3.0; randomized reaction times 7.6.1 (slower on average); 6.6.1 made bots more cautious toward the killer; 7.0.0 PTB: multiple bots no longer sabotage the same hook. — [Bots wiki](https://deadbydaylight.wiki.gg/wiki/Bots); [Twinfinite](https://twinfinite.net/news/dead-by-daylight-patch-6-6-1-makes-bots-think-twice-be-more-respectful/); [Comicbook](https://comicbook.com/gaming/news/dead-by-daylight-update-bots-patch-notes-revealed)
- Disconnect Bots replace a disconnected Survivor in Ranked since 7.1.0, HUD tagged "BOT"; PTB reports of bots also covering loading-screen disconnects. — [Bots wiki](https://deadbydaylight.wiki.gg/wiki/Bots); [PCGamesN](https://www.pcgamesn.com/dead-by-daylight/survivor-disconnect-bots)
- Killer bots "require vastly more training and optimisation" for complex powers; since 8.1.0 bots for Trapper, Wraith, Hillbilly, Nurse, Huntress replace a disconnected 2v8 killer only. 8.1.2 fixed bot pathing on steep hills; a Wraith bot fix stopped it fixating on a Zombie that body-blocked it. Earlier killer-bot bug fixes: standing still for long periods; no longer attacking a just-unhooked Survivor. — [Bots wiki](https://deadbydaylight.wiki.gg/wiki/Bots); [Sportskeeda 8.1.0](https://www.sportskeeda.com/esports/dead-by-daylight-update-8-1-0-patch-notes-detailed); [Comicbook](https://comicbook.com/gaming/news/dead-by-daylight-update-bots-patch-notes-revealed) (snippets)
- Feb 2025 2v8 event: up to two bots per Survivor side to cut queue times; players disliked them, BHVR reduced bots and ran triple XP; Killer waits dropped 3 minutes. — [OpenCritic](https://opencritic.com/news/12487/dead-by-daylight-removes-bots-from-2v8-encouraging-players-with-xp-boosts-instead)

### Inferences
- Lessons for a BOT hunter: randomize reaction time and skill-check failure, restrict to simple-power killers, build in no-tunnel behavior, avoid high bot share since players dislike it.

### Gaps
- Internal AI architecture (behavior trees, perception model): no public source found. Forum thread "Survivor bots improvements, suggestions, and observations" (forums.bhvr.com/dead-by-daylight/discussion/356393) not read.
