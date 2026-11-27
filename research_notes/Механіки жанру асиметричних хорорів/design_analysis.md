# Asymmetric horror design analysis and prior art (for a solo 2D top-down browser game: survivor fixes Python bugs, BOT hunter chases)

Note on evidence: about 13 searches/fetches only. Several key primary sources (GDC talks, Roblox game details) were not reachable or not verified; they are listed under Gaps. Inferences are my own opinion and marked as such.

## Why the genre works (tension: information asymmetry, terror radius, loops, risk/reward, pacing)

### Takeaway
DBD's core is hide-and-seek, made deliberately into two different games (not mirrored). Tension comes from asymmetric information plus a forced objective (generators) that pulls survivors toward danger. Primary design-rationale sources on terror radius and loops were not retrieved, so those parts rest on secondary sources.

### Cited Findings
- DBD prototypes "focused on the simplicity of hide and seek"; slasher films supply the stalk-and-hide tension (creative director Ashley Pannell) — [Game Developer](https://gamedeveloper.com/design/crafting-an-asymmetric-multiplayer-horror-experience-in-i-dead-by-daylight-i-)
- Core decision: "either make both sides feel similar with only minor differences, or make two completely different games"; they chose very different. Balance is an "arms race": add a mechanic, then level the field, continuing post-release — [Game Developer](https://gamedeveloper.com/design/crafting-an-asymmetric-multiplayer-horror-experience-in-i-dead-by-daylight-i-)
- Procedural maps were added because fear fades with repetition/memorization; pillars: "you never know where you'll be, what you'll face, where your objectives are" — [Game Developer](https://gamedeveloper.com/design/crafting-an-asymmetric-multiplayer-horror-experience-in-i-dead-by-daylight-i-)
- Game director Cote: goal was to recreate hide-and-seek dynamics; early versions lacked generator damage, had "infinite" loops and no Endgame Collapse, and fixing these "drastically improved" the game (as summarized by MeinMMO) — [MeinMMO interview](https://mein-mmo.de/en/interview-with-the-head-of-dead-by-daylight-we-were-quite-naive,902173)
- Terror radius/Heartbeat: audio cue when survivors enter the killer's radius, intensifying with proximity in three layers; radius varies by killer/power/add-ons (community wiki, secondary) — [DBD wiki](https://deadbydaylight.wiki.gg/wiki/Heartbeat)
- Devs planned an option to make the terror radius visible (accessibility) — [MeinMMO](https://mein-mmo.de/en/dead-by-daylight-makes-the-terror-radius-visible-a-nerf-for-all-killers,940001)
- GDC talks exist: Dave Richard 2018 (free on GDC YouTube) and "Dead by Daylight: Reflecting on 10 Years of Terror" (Cote, Richard) — [GDC schedule](https://schedule.gdconf.com/session/dead-by-daylight-reflecting-on-10-years-of-terror/917033); content not read.
- Forsaken (Roblox DBD-like) tension described as map control, pressure and coordination rather than jump scares (low-quality guide site) — [Designbeep](https://designbeep.com/2026/08/10/forsaken-roblox/)

### Inferences (opinion)
- Transferable: (1) a proximity audio/visual cue that scales with hunter distance (terror radius analog); (2) an objective that cannot be done while hiding (typing code keeps you stationary = risk/reward); (3) randomize layout/objective placement per run to fight memorization.
- Pallet/window loops are a 3D line-of-sight/pathing phenomenon; in 2D the equivalent is pillar/room circuits where the bot's pathfinding is what you outwit.

### Gaps
- No primary text on terror radius rationale, loop mind-games, or pacing-curve numbers; GDC talks not transcribed. Why Friday the 13th / Texas Chain Saw / Evil Dead struggled: GamesRadar fetch was truncated, only the headline (DBD still in Steam top 50 while those struggle) — [GamesRadar](https://www.gamesradar.com/games/survival-horror/theyre-not-good-enough-joke-devs-behind-the-self-feeding-horror-giant-still-in-the-steam-top-50-while-friday-the-13th-texas-chain-saw-massacre-and-evil-dead-multiplayers-rot/). Identity V not researched.

## Common criticisms and developer responses

### Takeaway
Tunneling and slugging were acknowledged by BHVR and targeted with rules; no confirmed developer counter to gen-rushing found. Whether the anti-tunnel changes stuck is disputed.

### Cited Findings
- Patch 9.2.0 plan (per MeinMMO): address tunneling and slugging; one rule: if the last-hooked survivor is killed, generators can no longer regress/be blocked — [MeinMMO](https://mein-mmo.de/en/dead-by-daylight-killer-ganz-neu-denken,1523493)
- August 2025 developer update (forum repost): anti-slug, survivor gets back up on their own after 90s slugged — [BHVR forums](https://forums.bhvr.com/dead-by-daylight/discussion/comment/3990749/)
- A player thread claims the anti-slug/anti-tunnel changes were scrapped (unconfirmed player claim) — [BHVR forums](https://forums.bhvr.com/dead-by-daylight/discussion/463476/slugging-and-tunneling)
- Player argument: if killers are punished for tunneling there should be a counter to gen-rushing; counter-argument that gen-rushing needs perks/items/luck (forum opinion) — [BHVR forums](https://forums.bhvr.com/dead-by-daylight/discussion/comment/3924901)

### Inferences (opinion)
- Solo play removes SWF/solo-queue and toxicity. Relevant failure modes become the gen-rush analog (player finishes too fast, hunter irrelevant) and snowballing (one mistake leads to a death spiral). Add comeback mechanics and cap run length.

### Gaps
- Nothing retrieved on solo-queue vs SWF, match length, snowballing, or toxicity beyond forum chatter.

## Hunter bot design (fair and scary vs AI)

### Takeaway
Alien: Isolation is the best-documented model: a two-layer system with an omniscient Director managing pacing via a menace gauge, and a non-cheating hunter that must find you with senses.

### Cited Findings
- Director always knows player location and periodically points the alien toward the player; the alien AI uses sensors only and does not cheat, so it can be fooled/evaded — [Game Developer / Thompson](https://www.gamedeveloper.com/design/the-perfect-organism-the-ai-of-alien-isolation)
- Menace gauge rises with proximity, line of sight, short walking distance; barely rises if the alien is close but in another room; at peak the director sends the alien away (neighboring areas/vents) so the player can recover — same source
- Utility/task system with priorities; "front stage" (sweep map, investigate noises) vs "backstage" (vents); 100+ behavior-tree nodes, about 30 top-level — same source
- Behaviors unlock by campaign progress, never by player deaths (would feel unfair); search order deliberately suboptimal with backtracking to look like hunting/doubt; designers can mark spots the alien never looks to avoid unfair ambushes; teleports only twice in a 12-18 hour campaign, both for cutscenes — same source
- Senses: hears footsteps (walk/run) and gunshots; short rays behind it so standing directly behind does not work — same source
- Philosophy "psychopathic serendipity": appears in the right place/time but unscripted; tension is varied so players are not constantly scared — same source
- Further coverage (not read in full): [Revisiting the AI of Alien: Isolation](https://www.gamedeveloper.com/design/revisiting-the-ai-of-alien-isolation), [Game Informer retrospective](https://gameinformer.com/retrospective/2025/06/24/how-creative-assembly-built-its-perfectly-evolved-ai-xenomorph)

### Inferences (opinion)
- Minimal bot: states Patrol, Investigate (noise/last seen), Chase, Search, Retreat. Menace gauge = one number from distance + line of sight; above threshold the bot retreats for N seconds, giving the player typing time. Noise sources: running, failed test run. Telegraph (sound/visual) before every lethal threat; never teleport.
- Rubber-banding: scale hunter patrol bias or speed to repair progress, hidden from the player (no evidence in sources).

### Gaps
- Granny/Piggy/Baldi/Roblox single-player modes and DBD bot behavior: no useful results (Forsaken search returned only guide sites; nothing on Piggy, Pillar Chase, Die of Death). Game AI Pro chapter citation unconfirmed.

## 2D / top-down vision, sound, chase

### Takeaway
Stealth games handle vision with cones plus graded detection meters occluded by walls; 2D removes vertical-loop problems but needs readable cone/radius feedback.

### Cited Findings
- Simple cones let a player stand next to a guard unseen; fixes: near-face "danger zone" with instant detection (Shadow Tactics), wider peripheral box (Splinter Cell Blacklist) — [Shadow Tactics](https://gamedeveloper.com/design/game-design-deep-dive-dynamic-detection-in-i-shadow-tactics-i-), [Blacklist](https://gamedeveloper.com/design/bringing-balance-to-stealth-ai-in-splinter-cell-blacklist)
- Detection meter fills slower with distance, peripheral vision, low light, crouching, stillness; instant detection on touching the cone feels unfair — [GMTK School of Stealth transcript](https://amara.org/subtitles/4SwBdOk0E4LH/en/1/download/How%20Stealth%20Game%20Guards%20See%20and%20Hear%20%20School%20of%20Stealth%20Part%201.en.txt)
- Metal Gear Solid drew vision cones on a top-down radar; one dev made cones blocked by walls for a clearer read; Mark of the Ninja is binary (in cone = visible) — same transcript

### Inferences (opinion)
- Fog of war with limited player sight, a visible hunter cone only when in view, and expanding noise rings for hearing. An audio cue (terror radius) compensates for the small 2D view.

### Gaps
- No 2D asymmetric-horror postmortems found; noise-investigation guard AI details not retrieved.

## Educational coding games and time pressure

### Takeaway
Evidence that time pressure helps learning to debug is weak. Related SE experiments show faster work but sometimes reduced thoroughness; effects are inconsistent. Game-based debugging education shows engagement gains with limited learning-outcome evidence.

### Cited Findings
- Systematic review: findings on time pressure in software engineering are inconsistent (no effect, positive, or inverted-U) — [arXiv 1901.05771](https://arxiv.org/pdf/1901.05771)
- Manual testing experiment: lower effectiveness and higher efficiency under time pressure (p<0.001 both) — [NCSU TR](https://techrep.csc.ncsu.edu/2007/TR-2007-2.pdf) (from search summary, not verified in full)
- Mantyla et al. ICSE 2014: time pressure raised efficiency in test-case development (d=1.279) and requirements review (d=0.650) with no significant loss of effectiveness or added frustration — [preprint](https://mmantyla.github.io/Mantyla_ICSE2014_Time_pressure_pre_print.pdf) (numbers from search summary; PDF fetch failed)
- Time pressure affected actual but not perceived performance in testers — [PMC study](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC7810279/) (summary only)
- Developers report tight deadlines push faster, less thorough debugging, risking missed root causes — [arXiv 2501.11792](https://arxiv.org/pdf/2501.11792)
- Sojourner under Sabotage (browser game for testing/debugging, 79 students): over 80% satisfied; less experienced students found debugging harder — [arXiv 2504.19287](https://arxiv.org/html/2504.19287v1)
- RoboBUG: rated more fun/engaging than a written assignment; aim was equal effectiveness (outcomes not confirmed) — [Ontario Tech](https://ir.library.ontariotechu.ca/handle/10155/536)
- VU Amsterdam bug-hunting games raised excitement and gave a better skill assessment — [VU](https://research.vu.nl/en/publications/bug-hunting-games-to-add-enthusiasm-in-software-testing-and-progr/)
- CodeCombat: a WPI course analysis found no formal learning assessment — [WPI](https://web.cs.wpi.edu/~rich/courses/imgd4600-c15/analyses/code-combat/index.html); no peer-reviewed outcome studies found for Untrusted or Screeps.

### Inferences (opinion)
- Keep hunter pressure soft: retreat windows, nothing that ticks while the player is reading/thinking, graded bug difficulty so the chase cost attaches to attempts. Rushing likely promotes guess-and-check, especially for novices. Untested hypothesis.

### Gaps
- No debugging-specific time-pressure experiment found; Hack 'n' Slash not researched; Code Hunt/Gidget outcomes not read.
