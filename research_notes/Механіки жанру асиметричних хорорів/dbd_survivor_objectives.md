# Dead by Daylight: survivor-side mechanics and objective systems

Source key: W-Gen = https://deadbydaylight.wiki.gg/wiki/Generators ; W-SC = https://deadbydaylight.wiki.gg/wiki/Skill_Checks ; W-Hook = https://deadbydaylight.wiki.gg/wiki/Hooks ; W-Gate = https://deadbydaylight.wiki.gg/wiki/Exit_Gates ; W-Res = https://deadbydaylight.wiki.gg/wiki/Resolve ; W-HS = https://deadbydaylight.wiki.gg/wiki/Health_States ; W-Move = https://deadbydaylight.wiki.gg/wiki/Movement_Speed ; W-BL = https://deadbydaylight.wiki.gg/wiki/Bloodlust ; W-Vault = https://deadbydaylight.wiki.gg/wiki/Vaulting ; W-Pal = https://deadbydaylight.wiki.gg/wiki/Pallets ; W-EGC = https://deadbydaylight.wiki.gg/wiki/Endgame_Collapse. Wiki pages were fetched 2026-11-27 (Hooks page last modified 16 Nov 2026), so values are current as of roughly patch 10.x. Wiki changelogs give patch numbers, not dates.

## Generators: count, repair time, co-op, regression, kicks

### Takeaway
Standard match: 7 generators on the map, 5 must be repaired, 90 charges each at 1 charge/s per survivor (90 s solo). Extra repairers have diminishing returns (4 survivors = 40.9 s, only 2.2x). Killers kick for 5% instant loss plus regression at 0.25 c/s. Since 7.5.0 each gen can take only 8 regression events.

### Cited Findings
- Ranked: 7 generators spawn, 5 must be repaired. Custom games scale with survivor count: 4 surv 7/5, 3 surv 6/4, 2 surv 5/3, 1 surv 4/2. 2v8 mode: 13 spawn, 8 needed. — [W-Gen](https://deadbydaylight.wiki.gg/wiki/Generators)
- Base requirement 90 charges; +1 charge/s per survivor, so 90 s solo. — [W-Gen](https://deadbydaylight.wiki.gg/wiki/Generators)
- Co-op penalty per survivor: 2 survivors -15% each (0.85 c/s each, 1.7 total, ~52.9 s); 3 survivors -30% (0.7 each, 2.1 total, ~42.9 s); 4 survivors -45% (0.55 each, 2.2 total, ~40.9 s). — [W-Gen](https://deadbydaylight.wiki.gg/wiki/Generators)
- Regression: -0.25 c/s. Repairing for at least +5% pauses regression. A nearly complete gen takes about 360 s to regress to zero. — [W-Gen](https://deadbydaylight.wiki.gg/wiki/Generators)
- Kick ("Damage Generator"): 1.8 s animation, instantly removes 5% progress and starts regression. — [W-Gen](https://deadbydaylight.wiki.gg/wiki/Generators)
- "Regression Event" = instant loss of at least 2.5% (kick or perk/add-on). Limit 8 events per gen; visual spikes appear from the 4th event on; at the limit the gen can no longer be interacted with by the killer's regression. Failed skill checks are exempt from the counter. — [W-Gen](https://deadbydaylight.wiki.gg/wiki/Generators)
- The 8-event cap arrived in patch 7.5.0 (released 30 Jan 2024); the same patch raised kick damage from 2.5% to 5%. — [search summary of 7.5.0 notes, mp1st](https://mp1st.com/?p=250834)
- Overcharge perk: +2/3/4% instant regression, 85% -> 130% regression speed for 30 s. — [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)
- Teamwork: Full Circuit perk: 5% faster repair with others, +15/20/25% Good zone per other repairer. — [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)
- Patch 9.2.0: Red Generators got an orange ring on pistons (visual only). — [W-Gen](https://deadbydaylight.wiki.gg/wiki/Generators)

### Inferences
- Two-person repair saves ~37 s of wall time for double the exposure, three saves ~47 s, and the fourth adds only ~2 s. This pushes survivors to spread across gens, a useful tension to borrow.
- Regression at 0.25 c/s is slow (360 s for 90 charges), so the kick's real value is the 5% instant hit plus forcing survivors back.

### Gaps
- Whether any 9.x/10.x patch changed the 8-event cap: web search found none, so none confirmed. One undated snippet claims kick = 2.5% and 1.8 s; the wiki says 5% and 1.8 s. Wiki (5%) used here.
- Passive (no-kick) regression delay time was not on the fetched portion of the page.

## Skill checks

### Takeaway
A skill check is rolled once per second while repairing/healing (8% chance per gen roll, 40% with toolbox, 12.5% med-kit healing). Zones are small (Great 3%, Good 13% of the dial for repair). Failure costs -10% progress, a 3 s stall, a loud noise alert and a gen explosion.

### Cited Findings
- Trigger roll once per second during skill-check-capable interactions. — [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)
- Generator repair: 8% per roll, Great zone 3%, Good zone 13%, duration 1.1 s, Great +1% progress, fail -10%. Toolbox repair: 40% trigger. — [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)
- Altruistic healing: 15% trigger, Great 3%, Good 15%, 1.2 s, Great +3%, fail -10%, 3 s cooldown. Self-heal Med-Kit 12.5%, self-heal perk 10.5%. — [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)
- Pointer always starts at 12 o'clock; latest success position about 11 o'clock. — [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)
- Failure: 3 s pause and -10% progress; the gen explodes; Loud Noise Notification shows the killer the location. Stopping repair mid-check counts as failure. — [W-Gen](https://deadbydaylight.wiki.gg/wiki/Generators), [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)
- Rewards: Good 50 BP, Great 300 BP (repair) / 150 BP (healing). — [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)
- Special/hard checks: Overcharge I/II/III Great zone 7/6/5%, duration 1.2/1.1/1 s, fail -13/-14/-15%; Oppression Great 5%, 1 s, fail -10%; Deputy's Badge 5%, fail -20%; Snapping Out of It (Dream World) 80% trigger, Great 12%, fail -25%, 2 s cooldown. — [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)
- Difficulty modifiers: Unnerving Presence +10% trigger and -40/50/60% zone size; Deadline +6/8/10% trigger; Razor Wires add-on +20% difficulty; Coulrophobia +50% pointer speed for heal checks in terror radius; Hyperfocus +4% trigger/rotation speed per token (max +24%); Rubber Gloves/Sponge +10/+20% Great zone (healing). — [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)
- Hex: Ruin (original) caused 3/4/5% regression on failed checks but is noted as no longer triggering that way. — [W-SC](https://deadbydaylight.wiki.gg/wiki/Skill_Checks)

### Inferences
- With an 8% per-second roll, a solo repairer expects roughly 7 checks per 90 s gen, and the Great bonus is small (+1%), so checks mainly act as a tension/noise source and risk, not a speed lever.
- Roughly 13-16% of the dial is a success window, so the check is easy but the penalty (noise reveal plus stall) is the design hook.

### Gaps
- Zone sizes are given as percentages of the dial, not degrees; whether "Good 13%" includes the Great zone was not verified.

## Health states, healing, Haste after hit

### Takeaway
Three states: healthy, injured (one hit), dying (second hit; down). Healing takes 16 charges at 1 c/s (16 s solo, 8 s with two). On-hit speed burst is 165% speed (6.6 m/s) for 1.8 s. Dying survivors bleed out after 240 s cumulative; recovery on the ground reaches 95% only.

### Cited Findings
- Healing: 16 charges per health state (was 12 until patch 2.3.0); +1 c/s per healer; two healers = 2 c/s. — [W-HS](https://deadbydaylight.wiki.gg/wiki/Health_States)
- Dying state: self-recovery stops at 95% at 50% of normal speed, 30.4 s; maximum cumulative time in dying state before death 240 s. — [W-HS](https://deadbydaylight.wiki.gg/wiki/Health_States)
- Deep Wound mending: 10 s self, 6 s altruistic (patch 8.6.0; was 12 s / 8 s after 3.4.0, 30 s before). Two mending survivors: -25% action speed penalty. — [W-HS](https://deadbydaylight.wiki.gg/wiki/Health_States)
- Hit speed burst: 6.6 m/s (165%) for 1.8 s (reduced from 2 s in patch 6.1.0), acceleration 10 m/s^2. — [W-Move](https://deadbydaylight.wiki.gg/wiki/Movement_Speed)
- Crawling: 0.7 m/s (17.5%) rising to 1.05 m/s (26.25%). — [W-Move](https://deadbydaylight.wiki.gg/wiki/Movement_Speed)
- Wiggle to escape the killer's carry: 16 s cumulative; carry speed 3.68 m/s. — [W-Hook](https://deadbydaylight.wiki.gg/wiki/Hooks)
- Unhook protections (Haste and Endurance, plus Elusive from 10.1.0): 10 s. History: 5 s (6.1.0) -> 10 s (6.2.0, Haste raised +7% to +10%) -> 15 s (9.3.0) -> 10 s (10.1.0). — [W-Hook](https://deadbydaylight.wiki.gg/wiki/Hooks)
- Perk-granted Haste examples: Adrenaline +50% for 4 s; Balanced Landing +50% for 3 s. — [Wiki Survivors page](https://deadbydaylight.wiki.gg/wiki/Survivors)

### Inferences
- The 1.8 s x 165% burst moves a survivor about 11.9 m (6.6 x 1.8, ignoring acceleration), a short gap-opener, not an escape.

### Gaps
- Deep Wound bleed-out timer length: not on the fetched pages (commonly cited as about 20 s, not verified here).
- Injured vs healthy move speed: wiki lists no difference (same 4.0 m/s).

## Hooks, rescue, anti-camp, anti-tunnel

### Takeaway
Two timed stages of 70 s each (140 s total); stage 3 is sacrifice. First-stage self-unhook is a 4% roll x3; stage 2 is a skill-check struggle. The Resolve anti-camp bar (7.3.0, reworked 9.3.0) fills faster the closer and longer the killer camps and grants a free self-unhook attempt. Going-Next Prevention (9.0.0) exists but is undocumented on the fetched pages.

### Cited Findings
- Stage 1: 70 s (100% to 51% of life bar); self-unhook 4% per attempt, max 3 attempts, each failed attempt removes 20 s. — [W-Hook](https://deadbydaylight.wiki.gg/wiki/Hooks)
- Stage 2 (struggle): 70 s (50% to 1%), 11 skill checks, each failure removes 20 s up to 3 failures; two consecutive misses can trigger sacrifice. — [W-Hook](https://deadbydaylight.wiki.gg/wiki/Hooks)
- Hooking animation 1.5 s; unhook by teammate 1 s; self-unhook attempt 1.5 s; safe unhook window 15 s; sabotage 3 s using 6 toolbox charges; sabotaged hook repairs after 30 s; hooks auto-repair 60 s after a sacrifice (8.1.0). — [W-Hook](https://deadbydaylight.wiki.gg/wiki/Hooks)
- Stage length history: 45 s -> 60 s (1.5.3) -> 70 s (8.2.0). Self-unhook animation 2.4 s -> 1.2 s (2.2.0). Sabotage time 16 s -> 3 s and auto-repair 180 s -> 30 s (3.6.0). — [W-Hook](https://deadbydaylight.wiki.gg/wiki/Hooks)
- Basement: 4 basement hooks on one post, indestructible (cannot be sabotaged); other hooks spawn at least 16 m from basement hooks (2.5.0). — [W-Hook](https://deadbydaylight.wiki.gg/wiki/Hooks)
- Resolve (anti-camp), introduced 7.3.0: bar of 100 charges, 16 m radius around the hook, base +1 c/s; distance multipliers 4 m x2.5, 10 m x1, 15 m x0.375, 16 m x0; time multiplier x1 at 0 s, x2 at 10 s, x4 at 20 s (resets on unhook); filling it grants a guaranteed self-unhook attempt. 9.3.0 added the time multiplier, halved base fill rate and set a 7 s grace period for all hooked survivors. — [W-Res](https://deadbydaylight.wiki.gg/wiki/Resolve)
- Going-Next Prevention added in 9.0.0 (changelog line only; mechanics not described). — [W-Hook](https://deadbydaylight.wiki.gg/wiki/Hooks)
- Anti-slug (tested on PTB 9.3.0, not implemented): bar 120 charges, +1 c/s, with about +33/66/99% for 2/3/4 dying survivors. — [W-Res](https://deadbydaylight.wiki.gg/wiki/Resolve)

### Inferences
- Total time on hook before death without help is about 140 s, minus 20 s per failed attempt, so the team has a real rescue window but is pressured.
- Design lesson: DBD patched camping with proximity-and-time-scaled counters, rather than hard bans.

### Gaps
- Going-Next Prevention details (the anti-tunnel mechanic): not found. Wiki Hooks and Resolve pages gave no description.
- Number of hooks on a map: only a "tiles / 3" formula (2.0.0) found.

## Chase tools: pallets, windows, speeds, Bloodlust, tracking

### Takeaway
Survivors run 4.0 m/s versus killers at 4.4 m/s (110%) or 4.6 m/s (115%), so killers gain slowly and loops/pallets create the gap. Pallets stun 2 s; killers need 2.34 s to break one. Fast vault 0.5 s, medium 0.9 s, slow 1.5 s. Bloodlust adds +0.2 m/s per tier at 15/25/35 s of chase.

### Cited Findings
- Survivor speeds: run 4.0 m/s (100%), walk 2.26 m/s (56.5%), crouch 1.13 m/s (28.25%). Killer base 4.4 m/s (110%) or 4.6 m/s (115%); Nurse 3.85 m/s; carrying 3.68 m/s (92%); lunge about 6.9 m/s. — [W-Move](https://deadbydaylight.wiki.gg/wiki/Movement_Speed)
- Pallet: stun 2 s when dropped (about 50% down); standard break 2.34 s (chainsaws about 1 s); a stunned carrier drops the survivor injured; pallets spawn at least 14/16/18/20 m apart. — [W-Pal](https://deadbydaylight.wiki.gg/wiki/Pallets)
- Vaults: Fast 0.5 s (run straight 2.5 m+, keeps momentum, loud), Medium 0.9 s (loud), Slow 1.5 s (walk, quiet), killer vault 1.7 s. The Pallets page lists Fast 1.1 s / Slow 2 s, which conflicts and looks older. — [W-Vault](https://deadbydaylight.wiki.gg/wiki/Vaulting); contradicted by [W-Pal](https://deadbydaylight.wiki.gg/wiki/Pallets)
- Window Blocker: the 3rd vault of the same window by the same survivor in one chase blocks it for that survivor for 30 s (added 1.1.2). — [W-Vault](https://deadbydaylight.wiki.gg/wiki/Vaulting)
- Bloodlust: Tier I at 15 s (+0.2 m/s), II at 25 s (+0.4), III at 35 s (+0.6); 10 s between tiers (from 15 s in 6.1.0). Starts when a survivor is within 12 m in field of view; chase ends past 18 m, after 5 s in a locker, after 8 s of lost line of sight, or when the survivor is outside +/-35 degrees; lost on pallet break, hit or power use. Earlier values: tier II +0.6 and III +1.2 before 2.2.0. — [W-BL](https://deadbydaylight.wiki.gg/wiki/Bloodlust)
- Community note: a Bloodlust tier is a flat +0.2 m/s, about 4.35% rather than 5% Haste. — [BHVR forum PSA](https://forums.bhvr.com/dead-by-daylight/discussion/368833/psa-bloodlust-tiers-are-not-5-haste)
- Tracking perks: Babysitter suppresses scratch marks and blood pools 20/25/30 s after an unhook; Bite the Bullet suppresses grunts of pain and healing noises; Dance With Me suppresses scratch marks 5 s. — [Wiki Survivors page](https://deadbydaylight.wiki.gg/wiki/Survivors), [W-Pal](https://deadbydaylight.wiki.gg/wiki/Pallets)

### Inferences
- A 0.4 to 0.6 m/s gap (10-15%) means a killer closes about 0.4-0.6 m per second, so a 35 s chase can net roughly 14-21 m; the pallet stun (2 s, about 8 m of survivor travel) resets that.
- Fast vault 0.5 s versus killer vault 1.7 s makes windows a strong survivor tool, hence the Window Blocker limit.

### Gaps
- Scratch mark and blood pool base mechanics (duration, interval) and grunt-of-pain radius: no values found.
- Pallets-per-map counts and tile/loop dimensions: not found.

## Exit gates, Endgame Collapse, Hatch

### Takeaway
After the last required gen, two exit gates power on; opening takes 20 s each. Opening a gate (or the killer closing the hatch) starts Endgame Collapse: a 2 min timer, slowed to half speed while survivors are dying, hooked or caged, capped at 4 min total.

### Cited Findings
- Gens needed = survivors + 1 (usually 5). 2 exit gates (3 in 2v8). Opening 20 s (from 15 s in 1.5.0). Killer can force-open in 0.75 s. Gate aura reveal after power: 12 s (from 7 s in 8.6.0). Switch lights at 25/50/75%. — [W-Gate](https://deadbydaylight.wiki.gg/wiki/Exit_Gates)
- Endgame Collapse (patch 2.7.0): timer 2 minutes, half speed while survivors are dying/hooked/caged, max 4 minutes; triggers when a gate is opened or the killer closes the hatch; blocks remaining gens; survivors left in the grounds at zero are sacrificed. — [W-EGC](https://deadbydaylight.wiki.gg/wiki/Endgame_Collapse)
- Hatch: for the last survivor; if the killer closes it, both gates power automatically, bypassing remaining gens. Down to the Last perk lets the last survivor open the hatch without a key with 3 tokens. — [W-Gate](https://deadbydaylight.wiki.gg/wiki/Exit_Gates)

### Inferences
- Slowing the collapse timer while survivors are in trouble prevents a trivial timer win, and the 4 min cap bounds total length.

### Gaps
- Hatch spawn condition (commonly one survivor left), hatch escape time: not on fetched pages.

## Typical match length

### Takeaway
No official figure found; community estimates cluster around 10-20 minutes, commonly 12-15.

### Cited Findings
- A 150-trial personal analysis: 2-25 min, mean about 10 min. — [Analysis of 150 Trials](https://elephant-asparagus-57lp.squarespace.com/dbd)
- Guide sites: about 12-15 min typical; 15-25 min in another listing; crowd sweet spot 10-15 min. — [cyberpost](https://cyberpost.co/how-long-is-a-good-chase-in-dbd/), [theglobalgaming](https://theglobalgaming.com/gaming/view-hours-played-check-playtime-dead-by-daylight)
- Steam users: about 19-21 min averages over small samples as Nurse. — [Steam discussion](https://steamcommunity.com/app/381210/discussions/0/2741975115075364377)
- BHVR has posted average game length graphs in data requests; numbers not retrieved. — [devtrackers mirror](https://devtrackers.gg/deadbydaylight/p/7b8835f4-community-community-data-requests)

### Inferences
- 5 gens x 90 s at 2-3 survivors repairing is about 4-5 min of pure repair, so killer pressure plus chases account for most of a 10-15 min match.

### Gaps
- No official or large-sample match length; all values anecdotal.
