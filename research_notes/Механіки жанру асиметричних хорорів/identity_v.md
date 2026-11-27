# Identity V (NetEase) mechanics and differences from Dead by Daylight

Method note: Fandom wikis (id5/identityv.fandom.com) returned HTTP 402 to fetch, so wiki facts come only via search-result snippets. Many numbers come from third-party guides and may be outdated. Version-dated items are flagged.

## Cipher machines, calibration, hunter interaction

### Takeaway
7 cipher machines spawn; 5 must be decoded to power the gates. Calibration is a needle/green-zone skill check; failing it costs progress, stuns briefly, and alerts the hunter. Exact decode time is disputed (~81-85 s solo).

### Cited Findings
- 7 machines on the map, 5 required to open the gates — [TopUpLive](https://www.topuplive.com/news/identity-v-guide-to-cipher-machine.html); [Wikipedia](https://en.wikipedia.org/wiki/Identity_V) (five required); wiki snippet via [Fandom Cipher Machines](https://identityv.fandom.com/wiki/Cipher_Machines)
- Calibration: a circle with a needle appears periodically; stopping it in the bright green zone gives a large progress boost. Failure: lose a large part of the cipher progress, brief stun (cannot move or decode), and an alarm shows the hunter the machine's exact location — [TopUpLive](https://www.topuplive.com/news/identity-v-guide-to-cipher-machine.html)
- Decode time solo: ~81 s (wiki snippet) vs ~85 s (strategy guide); match-level "decoding acceleration" about 3 minutes in makes all ciphers decode 30% faster (single-source snippet, uncertain) — [Fandom General Game Data / Cipher Machines (snippet)](https://identityv.fandom.com/wiki/Cipher_Machines); [Cosmo Strategy Guide](https://cosmocheats.com/game-guides/identity-v/)
- Co-op decoding: teaming on one machine speeds it up significantly but makes the team easier to catch — [TopUpLive](https://www.topuplive.com/news/identity-v-guide-to-cipher-machine.html)
- Machines show glowing icons to survivors; some survivors see all machine and ally locations. In DBD generators must generally be found by sight — [Game*Spark](https://www.gamespark.jp/article/2018/07/15/82292.html)
- Character-specific decoding: Luca boosts other machines' speed; Tracy's robot decodes a second cipher at once (via search summary of [TopUpLive](https://www.topuplive.com/news/identity-v-guide-to-cipher-machine.html)); Mind's Eye is the fastest decoder — [BlueStacks hunter guide](https://www.bluestacks.com/blog/game-guides/identity-v/iv-hunter-guide-en.html)
- Hunter interaction: Abnormal trait resets a large part of a cipher's progress; Teleport jumps to a cipher machine/gate; Listen/Tinnitus detect decoders (ear icon within 36 m) — [BlueStacks hunter guide](https://www.bluestacks.com/blog/game-guides/identity-v/iv-hunter-guide-en.html)
- Nov 2025 test-server notes: hunter talent Sabotage cipher decode lockout 40 s to 30 s; Famine detection range 18 m to 16 m, decode-speed reduction 9% to 12% — [Official Nov 2025 announcement](https://www.identityvgame.com/en/news/announcement/20251114/35288_1270952.html)
- Hunter tactic "three-gen": pick three nearby ciphers and force survivors to leave them for last; chasing near active ciphers makes others stop decoding — [BlueStacks hunter guide](https://www.bluestacks.com/blog/game-guides/identity-v/iv-hunter-guide-en.html)

### Inferences
- Calibration is an explicit risk/reward gamble with a hunter ping, much like DBD skill checks, but the penalty is a stun plus progress loss, not only a regression.
- Machines being visible on-screen/by icon suits a top-down camera where line of sight is limited.

### Gaps
- Official current decode time and whether the 3-minute acceleration is still live: unconfirmed.
- Calibration frequency and the exact progress loss: no numbers found.

## Exit gates, dungeon, endgame

### Takeaway
Two gates are active per match; escape also possible via dungeon (hatch-like) or hunter surrender. Survivors get a movement boost on last cipher via a talent.

### Cited Findings
- Two exit gates per map, locations shown after required ciphers done; gates stay inactive until then — [TopUpLive Exit Gates](https://www.topuplive.com/news/identity-v-exit-gates-explained.html) (low-quality source; its claim that only healthy survivors can escape is unverified and I believe wrong)
- Gates open in about 10 s (older wiki); progress is kept if you stop. Claustrophobia hunter talent slows opening (older wiki: slows; newer wiki: 70% slower when 4+ survivors active) — [Fandom Exit Gates (snippet)](https://id5.fandom.com/wiki/Exit_Gates)
- Dungeon is one of three escape routes (gate, dungeon, hunter surrender), in a corner of the map — [Fandom Dungeon/Exit Gates (snippet)](https://id5.fandom.com/wiki/Dungeon)
- Win conditions: survivors win with 3+ escapes; hunter needs 3+ eliminated; 2 and 2 is a draw — [Wikipedia](https://en.wikipedia.org/wiki/Identity_V)
- Borrowed Time (survivor talent): +50% movement speed after the last cipher completes; most survivors take it. Distraction talent reveals hunter for 5 s every 40 s after gate opens — [Fandom General Game Data (snippet)](https://id5.fandom.com/wiki/General_Game_Data); [Official Nov 2025](https://www.identityvgame.com/en/news/announcement/20251114/35288_1270952.html)

### Gaps
- Dungeon opening conditions and timing: not found. DBD Hatch/Endgame Collapse equivalents not confirmed.

## Rocket chairs and elimination

### Takeaway
Three chair stages; stages 1-2 are 30 s each (current-wiki snippet). Rescue before the 50% mark allows another chair; after it, next chair eliminates. Second chair begins already half full.

### Cited Findings
- Stages 1 and 2 are 30 s each; stage 3 for the last survivor/third chair; rescue before the half mark (thin red line) allows a second round; after it, next chair sends off — [Fandom Rocket Chair (snippet)](https://id5.fandom.com/wiki/Rocket_Chair)
- Second chair starts half full; third is instant elimination — [Fandom Rocket Chair (snippet)](https://id5.fandom.com/wiki/Rocket_Chair); contradicted by archived page with 45 s stages and other values, and by [BitTopup](https://bittopup.com/article/What-is-Identity-V-IDV-Complete-Beginners-Guide-to-the-Asymmetrical-Horror-Game) (outdated or unreliable)
- Base rescue time dropped 1 s to 0.86 s; Knight 0.8 s to 0.7 s (Nov 2025 test) — [Official](https://www.identityvgame.com/en/news/announcement/20251114/35288_1270952.html)
- Hitting a rescuer mid-interaction causes a Terror Shock that downs them instantly — [BlueStacks hunter guide](https://www.bluestacks.com/blog/game-guides/identity-v/iv-hunter-guide-en.html)
- Rescue talents: one cuts chair countdown 10%; Magician rescue time +40% — [Fandom talents (snippet)](https://identityv.fandom.com/wiki/At_Ease)
- Chairs replace hooks; weapons are plush-toy styled — [Game*Spark](https://www.gamespark.jp/article/2018/07/15/82292.html)
- Rescue timing is critical: too early or late can lose the match; "rescue at about 49%" tip — [Pocket Gamer](https://www.pocketgamer.com/identity-v/identity-v-cheats-and-tips-everything-you-need-to-survive/); [Buffget](https://buffget.com/news/master-identity-v-advanced-rescues-2025-1015-faster-saves-60s)

### Gaps
- Whether the chair timer in 2025-26 is still 30 s: not verified. Core 3-stage model is likely stable but low confidence.

## Survivor health, healing

### Takeaway
Survivors have healthy, injured, downed states; chair follows downed. Self-heal is a talent with a cap, so injury is mostly resolved by teammates.

### Cited Findings
- Healing talent (self-heal while injured) is 0.3/0.45/0.6 %/s with cap 30/45/60% in live; test server proposes 0.2/0.4/0.6 %/s, cap 20/40/60% — [Official Nov 2025](https://www.identityvgame.com/en/news/announcement/20251114/35288_1270952.html)
- Healing a injured survivor takes about 15 s; downed about 30 s (typical, speed-dependent) — [Fandom (snippet)](https://id5.fandom.com/wiki/General_Game_Data)
- Touch Effect talent: post-heal acceleration 15/25/35% to 15/30/45% in test — [Official Nov 2025](https://www.identityvgame.com/en/news/announcement/20251114/35288_1270952.html)
- Wounded survivors are quicker to eliminate; hunters target recently rescued survivors — [BlueStacks](https://www.bluestacks.com/blog/game-guides/identity-v/iv-hunter-guide-en.html)

### Gaps
- Crawl/"downed" mechanics, number of hits (commonly 2 hits to down; not confirmed in sources found), and injured speed penalty: not found.

## Hunters, traits, terror radius

### Takeaway
Hunters have unique form changes unlocked mid-match plus 1 selectable trait set. Third-person camera. Detection via Tinnitus icon, not DBD-style music terror radius.

### Cited Findings
- Hunter kit: inner personality (talents), outer traits, selectable supplementary traits, unique "form change" that unlocks/strengthens during a match on conditions — [Game*Spark](https://www.gamespark.jp/article/2018/07/15/82292.html)
- Traits: Listen (detect running/vaulting survivors); Patroller (small fast patroller grabs/slows nearby survivor, ~100 s cooldown); Teleport (to undecoded cipher, chair, gate; ~100 s cooldown); Peeper (60 s marker highlighting survivors); Blink (short instant teleport, ~150 s cooldown, called one of the strongest in high-tier play); Excitement (brief stun immunity); Abnormal (cipher progress reset; one Portuguese guide describes control immunity for 5 s, a conflict) — [BlueStacks](https://www.bluestacks.com/blog/game-guides/identity-v/iv-hunter-guide-en.html); [Fandom skills (snippet)](https://identityv.gamepedia.com/File:Skill_Teleport.png); [BlueStacks PT](https://www.bluestacks.com/pt-br/blog/game-guides/identity-v/identity-v-special-abilities-talents-guide-ptbr.html)
- Tinnitus ear icon when a survivor is within 36 m — [BlueStacks](https://www.bluestacks.com/blog/game-guides/identity-v/iv-hunter-guide-en.html)
- Hunters have longer attack reach, visible footprints and blood trails, and a Listen scouting skill; grass crouch gives far less stealth — [Game*Spark](https://www.gamespark.jp/article/2018/07/15/82292.html)
- Example numbers: Geisha normal attack range 2.95 m, charged 3.21 m, miss recovery 0.66 s, hit 0.95 s — [Official Nov 2025](https://www.identityvgame.com/en/news/announcement/20251114/35288_1270952.html)
- Hunter talents (e.g. Obsession: +6% speed for 15 s after chase ends if no moving survivor within 16 m ahead) — [Official June 2025](https://www.identityvgame.com/en/news/announcement/20250619/35288_1241796.html)
- Tip: if no hit within about 60 s, switch targets; herd toward the basement (one exit, no pallets) — [BlueStacks](https://www.bluestacks.com/blog/game-guides/identity-v/iv-hunter-guide-en.html)

### Gaps
- Base hunter movement speed, a heartbeat/terror radius number, and the exact thresholds that unlock form changes: not found.

## Survivor characters, talents vs DBD perks

### Takeaway
Each survivor has fixed passive/active abilities (not swappable); customization is via a talent tree (resettable) shared across characters. Your named talents are real in part: Knee Jerk Reflex and Borrowed Time exist; Tide Turner and Broken Windows not confirmed.

### Cited Findings
- DBD gives each survivor a unique perk; IDV survivors have non-switchable "outer traits" (passive/active); players spend talent points in an "inner personality" tree, easy to reset — [Game*Spark](https://www.gamespark.jp/article/2018/07/15/82292.html)
- Knee Jerk Reflex: after initial acceleration, +8% speed for 4 s within hunter's alert range (test change) — [Official Nov 2025](https://www.identityvgame.com/en/news/announcement/20251114/35288_1270952.html)
- Other talents seen: Empathy (speed bonus after ally hit; 14% for 12 s, range 14 m in test), Sensory Adaptation (hunter outline 7 s), Healing, Touch Effect — same source
- Example character kits: Doctor (self-heal item), Priestess (passages), Perfumer, Toy Merchant (Catapult), Lawyer, Cowboy lasso — same source
- A Fandom-based note says survivor talents have "At Ease" style talents (Fandom): [At Ease](https://identityv.fandom.com/wiki/At_Ease)
- Hunters use talents too: Rage, Desperate Fight, Addiction, Berserker, Inertia — [Official](https://www.identityvgame.com/en/news/announcement/20250619/35288_1241796.html)

### Gaps
- Tide Turner and Broken Windows in IDV: no source found (may be DBD-specific). Talent tree size/point totals: not found.

## Chase, camera, map structure

### Takeaway
Third-person overhead camera makes looping hard; hunters see better than in DBD's first-person. Kiting with pallets/windows buys cipher time.

### Cited Findings
- Hunters are third person in IDV, first person in DBD; touch controls make camera control while running and looking behind harder, so pallet-loop tactic is harder; hunters can clip into objects at first — [Game*Spark](https://www.gamespark.jp/article/2018/07/15/82292.html)
- Kiters loop pallets/windows to waste hunter time; use obstacles and map structures — [Prima Games](https://primagames.com/tips/identity-v-how-get-started)
- Kiting about 60 s is cited as a good benchmark (commercial guide, unverified) — [Buffget](https://buffget.com/news/master-identity-v-advanced-rescues-2025-1015-faster-saves-60s)
- Survivors win as a team, decoders vs kiters vs rescuers roles — [Prima Games](https://primagames.com/tips/identity-v-how-get-started)

### Gaps
- Pallet stun duration, vault speeds, map object counts: not found.

## Match length, ranking, criticism

### Takeaway
Typical match 8-12 minutes (single source). Ranked has eight tiers; also character-points leaderboards. Criticism sources were thin.

### Cited Findings
- Average match 8-12 min — [Cosmo Strategy Guide](https://cosmocheats.com/game-guides/identity-v/) (single source)
- Ranked: only at specific times each day; character points (per character, decaying, reset each season) and eight tier divisions via rank points; five-player ranked on weekends — [Wikipedia](https://en.wikipedia.org/wiki/Identity_V)
- Sportsmanship score (品性値) penalty system, ages 9+, DBD relies on report bans — [Game*Spark](https://www.gamespark.jp/article/2018/07/15/82292.html)
- Matchmaking: 1 hunter, 4 survivors; mobile and free to play; more cartoonish tone — [Prima via search](https://primagames.com/tips/what-are-differences-between-identity-v-and-dead-daylight); [GINX](https://www.ginx.tv/en/?p=46539)
- Game*Spark: IDV survivors have a harder time in chases than in DBD

### Gaps
- Design criticisms (pay-to-win, hunter/survivor balance, matchmaking waits): not covered by sources retrieved.

## Summary: differences from DBD relevant to top-down/third-person design
- Camera: third-person for hunter (DBD first-person); camera-based reading of loops is harder.
- Generators vs ciphers: 7 spawn, 5 needed; machine icons are visible; calibration failure pings hunter and stuns.
- Chairs: 3-stage, 50% rescue threshold; rescuer terror shock.
- Fixed survivor abilities + resettable talent tree instead of 4 perks; hunters have mid-match form changes and selectable traits (Blink, Teleport).
- Hunter detection via Tinnitus icon within 36 m.
- Win/draw: 3 escape wins, 2-2 draw; dungeon + gates + surrender escape.
