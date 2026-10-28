# Playtest: ten simulated players (v0.9.0)

Ten scripted players played the game in a real browser (Chromium, WebGL),
each with a different setup and play style. They drove the game through its
own input — keyboard and mouse events, a controller via the Gamepad API,
touch — at a fixed 60 updates a second, read what was on screen, and logged
what happened to them. The findings below were then checked in the code and
fixed; every fix was played again by the same player.

**What this is and isn't.** Scripted players catch broken flows, unreadable
or untranslated screens, layout bugs, unfair moments (deaths, ambushes) and
places where the game asks for something a player can't do. They can't tell
you whether combat *feels* good, whether the art lands, or whether a scene is
moving — that still needs real people. Frame rates here mean nothing: the
sandbox has no GPU.

## The ten players

| # | Player | Setup | Played |
|---|---|---|---|
| 1 | Nimal, first-timer | Keyboard + mouse, 1280×720 | First launch → intro → title → new game → tutorial → story |
| 2 | Sarah, Steam Deck | Controller only, 1280×800 | Intro and menus with the pad, tutorial prompts |
| 3 | Kenji | Japanese browser | Auto-detected language; title, settings, HUD, journal, inventory |
| 4 | Priya | Sinhala | Same, in the home language |
| 5 | Marco, action fan | Keyboard + mouse | Endless Siege, 7½ minutes: kill times, damage taken |
| 6 | Aisha, story lover | Keyboard + mouse | A Chapter 2 save, watching every scene |
| 7 | Tom, explorer | Keyboard + mouse | Walked to every edge of Lanka Highlands, drove a vehicle, tried co-op |
| 8 | Lena | UI scale 1.5, colour-blind filter, reduced motion, big subtitles | Title, settings, HUD, cutscene subtitles |
| 9 | Dev, low-end laptop | 1366×768, low graphics | Land load times and memory across five lands |
| 10 | Jay, phone | 844×390 landscape, touch | Title, touch HUD, tutorial, pause menu |

## What they found, and what changed

| # | Found | Who | Fix | Re-played |
|---|---|---|---|---|
| 1 | **Yakshas attacked during the tutorial.** Standing still on "Walk the meadow", a roaming pack arrived at 8 s and another at 22 s: 600 HP lost in 90 s, several downs before learning to shoot. | Nimal | Roaming packs hold off during the tutorial, during scenes, and for the first 40 s of a visit (`Siege.calm`). | 0 damage through the tutorial |
| 2 | **Respawn camping.** Downed, then respawned into the pack that did it — 13 downs in a row at the same spot. | Aisha | Respawning blows nearby Yakshas back to 20 m and stuns them, with 3.5 s of safety (`Game.clearRespawn`). | 1 down in 7 minutes |
| 3 | **A new game asked for one of 15 lands**, each with a paragraph, before any play. | Nimal | An empty slot starts the story in the Bone Meadows; "Start in another land" is a small extra. | — |
| 4 | **The title menu ran off a 720p screen**: 14 big buttons, Settings and Controls below the fold; worse on a phone. | Nimal, Jay | The main actions stay large; the rest sit in a compact two-column grid, links in a row; short screens get a smaller logo and two columns. | Fits at 1280×720, 1280×800, 844×390 |
| 5 | **UI scale above 1 pushed menus off screen**: "PAUSED", Settings and Leave could not be reached. | Lena | A scaled panel's height limit now accounts for the scale. | Nothing off screen at 1.5× |
| 6 | **The intro could not be skipped with a controller** — a Steam Deck player sat through all of it. | Sarah | Any controller button skips it. | Skips with A |
| 7 | **The tutorial was English in every language**, plus the title's controls line, the ink names, the weather chip, "Saved", most of the journal (siege entries, "In progress", "Reward", mission types) and "Ink Shards". | Kenji, Priya | All wrapped for translation; 89 new strings in the 18 languages; mission types get readable names (`MISSION_TYPE_NAMES`). | Title, HUD, settings, tutorial translated |
| 8 | **The tutorial spoke to the wrong device**: "look with the mouse" and "Esc → skip" on a phone and a controller. | Jay, Sarah | Wording follows the device in hand (keys / controller / touch) and updates when you switch; the skip hint names your button. | — |
| 9 | **The day-streak banner covered the first tutorial card** (and the start of a loaded save). | Nimal, Aisha | The streak waits until the tutorial and opening scenes are done. | — |
| 10 | **The training Yaksha could spawn up a bank or behind something**, out of reach of a first arrow. | Nimal | It is placed at the first spot ahead with a clear, level line of sight. | — |
| 11 | The land-name banner stayed in English ("BONE MEADOWS"); the intro's skip hint and slam line too. | Kenji | Translated before upper-casing; the cinematic words them when shown. | — |
| 12 | On a phone, the weapon button sat under the minimap. | Jay | Moved above the crouch button. | No overlaps |
| 13 | **The objective marker pointed at the wrong banner during a siege**: it led to the nearest unclaimed banner while another one was under attack, and "Defend the banner" gave no hint where. | Nimal | Guidance points at the banner under siege first; the defend line adds the distance and a direction arrow when you are more than 25 m away. | Marker on the sieged banner |
| 14 | **A siege wave could never end in mist.** After a respawn far away, the wave's last Yaksha lost sight of everyone and stood idle out of view — "wave 1/3 · 2 left" for minutes. | Nimal | Siege attackers always know where the banner's defenders are, whatever the weather. | Attackers back on the player within 20 s |

## Noted, not changed

- **Online co-op needs a server.** Without one, Quick match says "No game
  server reachable" and then "Disconnected from the server". The messages are
  clear, but for a Steam release a matchmaking/relay server has to be running
  (or co-op listed as "host your own").
- **Accepting a mission is the same key as talking.** Mashing E through a
  villager's lines can accept their mission; the prompt does say
  "walk away to decline".
- **The opening waves of Endless Siege are gentle** for an action player:
  21 banished, no downs, 120 HP lost in 7½ minutes.
- **Load times** in the sandbox (software rendering): 2.6–4.9 s per land with
  everything built up front. Real hardware will be faster.

## Running it again

The harness lives outside the repo (it drives a dev server); the regression
tests for these fixes are in `tests/playtest.test.ts`.
