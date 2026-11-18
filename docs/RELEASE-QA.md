# Release QA (before the Steam release)

Everything from the pre-release test plan that a machine can do was run on
version 0.13.0, in a Linux container with no GPU (Chromium and Electron
drawing with SwiftShader, a software renderer), under a virtual display with a
window manager. What needs real hardware, real Windows drivers or real people
is in the hands-on checklists at the end, ready to tick.

Software rendering makes every **frame time and load time** here far slower
than on a real GPU: use those numbers only to compare lands with each other.
Draw calls, triangles, memory, errors, layouts and gameplay are the same on
any machine.

## Summary

| Area | Result |
|---|---|
| Build, unit tests, sub-folder hosting | Pass (after fix 1) |
| Electron desktop smoke test, packaged Linux build, Windows package | Pass (after fixes 2, 3 and 5) |
| Frame pacing at 30, 60, 120, 144 Hz; CPU throttled 4× | Pass (after fix 4) |
| GPU and memory profile of all 25 lands; leak test | Pass; 2 lands over budget (tickets P1, P2) |
| Compatibility matrix, 10 screens from 1280×720 to 32:9 and 4K | Pass (after fixes 6 and 8) |
| Settings, save/load, menus, core loop | Pass (after fix 7) |
| Steam Deck pass, story and campaign browser suites | Pass (after fix 9); see [Browser suites](#browser-suites) |
| Real hardware, Windows GPU vendors, real players | Hands-on checklists below |

## Bugs found and fixed

| # | Found by | Bug | Fix |
|---|---|---|---|
| 1 | Sub-folder test | **The game only worked at the root of a website.** The build asked for `/assets/…`, `/brand/…`, `/favicon.svg`, so on itch.io, a CDN folder or any `/games/helarrow/` page it loaded with no logo, broken images or not at all. | Vite `base: './'`; the page and `src/ui/brand.ts` use relative paths (`import.meta.env.BASE_URL`). `tests/release/subpath.mjs` serves the build from `/games/helarrow/`. |
| 2 | Packaged test | **Minimising or Alt-Tabbing the desktop game didn't pause or mute it.** The shell keeps background throttling off (so co-op keeps its connection), which also means the page always reports itself visible: the game never knew it was in the background. | The shell sends the window's focus, blur, minimise, restore, hide and show to the page (`window:state`). A solo game pauses when the window loses focus, and the game falls silent while in the background. Two new settings (default on, translated into all 18 languages): **Mute when the game is in the background** and **Pause when the game loses focus**. |
| 3 | Packaged test | **Sound came back while the game was still in the background.** Opening the pause menu resumed the audio, even when the pause was caused by minimising. | `Audio` keeps an "away" flag; nothing resumes it until the window is back. |
| 4 | Pacing test | **Jumps and arrows came out differently at different frame rates.** Gravity was integrated with plain Euler steps, so a jump at 30 FPS went 5 % higher and stayed longer in the air than at 60, and arrow drop changed with the frame rate. Over many frames this made a 144 Hz player's arrows land differently from a 60 Hz player's. | Trapezoid steps (half the old velocity plus half the new) for the hero, arrows and thrown rocks: exact under constant gravity at any frame rate. Now within 3 % at every rate, which is the one frame of rounding the test can see. |
| 5 | Packaged test (150 % scaling) | **Moving the game to a monitor with a different scaling (100 % → 150 %) kept the old sharpness.** The renderer read the display's pixel ratio once. | The renderer follows the pixel ratio whenever it changes (a `resolution` media query, and every resize). |
| 6 | Compatibility sweep | **On a 4K or 1440p monitor at 100 % scaling the HUD and menus stayed at their 1080p size**: on a 4K screen the HUD took a quarter of the height it takes at 1080p, with 7 px text. | The HUD and menus grow with the window above 1296 px tall (×1.33 at 1440p, ×2 at 4K), on top of the player's own UI scale (`src/ui/screenScale.ts`). The minimap and the weather and omen chips move down by as much as the clusters above them grow, so nothing overlaps (this also fixes overlaps at UI scale 1.5); the first-launch privacy box grows from its corner instead of off the right edge. A 4K monitor at 200 % scaling is unchanged. |
| 7 | Compatibility sweep | **Changing the graphics quality mid-game didn't change the shadow resolution** until the game was restarted: Very Low kept a 2,048 px shadow map, Ultra didn't get its 4,096. | The shadow map is reallocated at the preset's size when the preset changes. |
| 8 | Compatibility sweep | **At 1280×720 the controls line under the title menu ran 13 px off the bottom of the screen.** | Hidden on screens under 740 px tall (the tutorial teaches the same keys). |
| 9 | Story suite | **The story could never get past Act XVIII.** The Salt Cathedral (Poland) asked for hero level 41, but heroes stop at level 40, so every player would have been stuck there for good. The five chapters after it asked for levels 43 to 52. | The Salt Cathedral asks for level 40, the highest level. The impossible level steps in the five later chapters are removed (each still has its "Finish missions" step), and every translation follows. A unit test now checks that no story step asks for more than the level cap. |

## Smoke and build verification

- `npm run build`: passes; `npm test`: 173 files, 941 tests, all pass.
- `npm run test:release:subpath`: the built game boots from `/games/helarrow/` with no failed requests.
- **Release build hygiene** (checked in `tests/release/packaged.mjs` on the shipped build):
  packaged (`app.isPackaged`), no menu bar, so no developer-tools shortcuts;
  Ctrl+Shift+I and F12 open nothing; no test flags in the page address
  (`?syncload`, `?nointro`, `?safe`, `?renderer`); the page is sandboxed,
  context-isolated, and has no `require` or `process`.
- **Steamworks development files**: `steam_appid.txt` (Valve's 480 "Spacewar"
  test app) is in every local build folder for development, and the
  SteamPipe depot scripts exclude it (checked with a dry run of
  `scripts/steampipe.mjs` on both builds: `FileExclusion "steam_appid.txt"`,
  plus `*.pdb`, `*.map`, `*.blockmap`). Each uploaded build gets
  `steam_build.json` instead, so a copy started outside Steam relaunches
  through Steam (`RestartAppIfNecessary`). The Steamworks SDK itself is not in
  the repository.
- `npm run qa:windows`: 10,302 files, longest installed path 147 characters
  (limit 260), no reserved names, case clashes or Windows-only code problems.

## Functional and ad-hoc

`npm run test:release:sweep` (`tests/release/sweep.mjs`):

- **Settings**: master, music and effects volume, background mute, focus
  pause, shadows, quality and language apply at once and are all still set
  after the game is restarted.
- **Quality presets**: changed mid-game, very low → ultra each raise the
  shadow map (512 → 4,096, reallocated at once: fix 7) and the scene's pixel
  ratio (1 → 2).
- **Save and load**: a campaign save in Yamato Province with the hero moved
  and shards earned comes back identical after quitting to the title and
  loading the slot.
- **Menus**: 13 screens (inventory, journal, skills, challenges, events,
  codex, map, wardrobe, settings, controls, levels, pause, credits) open from
  a game with content and no errors; Esc pauses and resumes.
- **Core loop**: draw, loose, hit and banish a Yaksha through the game's own
  input, and walk over its drop.

Plus the existing suites: `npm test` (unit), `npm run test:browser` (the full
browser suite), `npm run test:deck`, `test:story`, `test:campaign`,
`test:desktop`, `test:leak`.

## Compatibility: screens

Each at its own size and pixel density: title, a game and the pause and
settings menus drawn; canvas fills the window; camera aspect matches it;
horizontal field of view sane; nothing of the HUD or menus off screen; no
errors.

| Screen | Result | Canvas | Field of view (tall / wide) | HUD share of the height |
|---|---|---|---|---|
| 1280×720 | Pass | 1,280 px at 1.00× | 62° / 94° | 41.7 % |
| 1366×768 | Pass | 1,366 px at 1.00× | 62° / 94° | 39.1 % |
| Steam Deck 1280×800 | Pass | 1,280 px at 1.00× | 62° / 88° | 37.5 % |
| 1920×1080 | Pass | 1,920 px at 1.00× | 62° / 94° | 27.8 % |
| 2560×1440 | Pass | 2,560 px at 1.00× | 62° / 94° | 27.7 % |
| 21:9 2560×1080 | Pass | 2,560 px at 1.00× | 62° / 110° | 27.8 % |
| 21:9 3440×1440 | Pass | 3,440 px at 1.00× | 62° / 110° | 27.7 % |
| 32:9 5120×1440 | Pass | 5,120 px at 1.00× | 62° / 130° | 27.7 % |
| 4K 3840×2160 | Pass | 3,840 px at 1.00× | 62° / 94° | 27.8 % |
| 4K as 1920×1080 at 200 % | Pass | 2,880 px at 1.50× | 62° / 94° | 27.8 % |

Wider screens see more to the sides at the same vertical field of view (hor+), never a stretched or cropped picture. The HUD's share of the height stays at 1080p's on 1440p and 4K (fix 6); on short screens it is a larger share, as designed.

The packaged Electron build was also resized live from 960×540 to 3440×1440,
taken to fullscreen and back, and started at 150 % display scaling: all pass.
The window keeps a 960×540 minimum on purpose (smaller and the HUD crowds).

## Core Three.js and web layer

### Headless E2E, bots and visual regression

- Full browser suite (Playwright, Chromium, WebGL2): scripted players drive
  the game through keyboard, mouse, controller and touch events — tutorial,
  story, campaign, sieges, co-op, field battles, powers, the Steam Deck pass.
- **Visual regression**: `npm run test:release:profile` renders every land
  from a fixed camera and compares a 64×36 fingerprint with
  `tests/release/baseline.json` (fails over 8 grey levels of mean change: a
  missing sky, a black screen, a land drawn wrong). `UPDATE=1` rewrites the
  baseline after an intended change.
- **Console errors**: every release test fails on any uncaught page error or
  console error.

### GPU and memory

All 25 lands at 1920×1080 on High (`REPORT=dir` writes this table and a
picture per land):

| # | Land | Load (s) | First frame (s) | Draw calls | Triangles | Programs | Geometries | Textures | Heap (MB) |
|---|---|---|---|---|---|---|---|---|---|
| 0 | Bone Meadows | 1.4 | 31.5 | 1953 | 2.11 M | 111 | 1115 | 11 | 122 |
| 1 | Lanka Highlands | 1.6 | 1.1 | **2543** | 2.48 M | 105 | 1235 | 11 | 200 |
| 2 | Atlas of Wonders | 1.1 | 0.5 | 1519 | 2.18 M | 107 | 679 | 11 | 192 |
| 3 | Northern Highlands | 1.0 | 0.3 | 2062 | 1.99 M | 104 | 1156 | 11 | 165 |
| 4 | Yamato Province | 1.4 | 0.6 | 2104 | 2.26 M | 110 | 1263 | 11 | 208 |
| 5 | Joseon Valley | 1.2 | 0.5 | 1511 | 2.20 M | 108 | 837 | 11 | 232 |
| 6 | Kingdom of Anuradhapura | 1.3 | 0.5 | 2107 | 2.69 M | 107 | 1114 | 11 | 236 |
| 7 | The Silk Road | 1.1 | 0.4 | 1719 | 1.90 M | 106 | 1025 | 11 | 216 |
| 8 | Angkor Jungle | 1.3 | 0.5 | 1896 | **3.05 M** | 108 | 883 | 11 | 211 |
| 9 | The High Himalaya | 1.3 | 0.5 | 2023 | 2.08 M | 105 | 996 | 11 | 220 |
| 10 | The Margin | 0.9 | 0.4 | 1389 | 1.64 M | 103 | 681 | 11 | 175 |
| 11 | Bagan | 1.2 | 0.4 | 1448 | 2.43 M | 107 | 755 | 11 | 206 |
| 12 | Ravana’s Kingdom | 1.3 | 0.4 | 1907 | 2.44 M | 107 | 875 | 11 | 243 |
| 13 | The Hill Country | 1.4 | 0.6 | 1782 | 2.26 M | 111 | 921 | 11 | 222 |
| 14 | The Southern Shore | 1.4 | 0.5 | 1799 | 1.93 M | 111 | 1174 | 11 | 218 |
| 15 | The Middle Kingdom | 1.3 | 0.6 | 1584 | 2.52 M | 113 | 851 | 11 | 231 |
| 16 | The Birch Kingdom | 1.3 | 0.5 | 1894 | 2.34 M | 109 | 1014 | 11 | 234 |
| 17 | The Green Sea | 1.1 | 0.5 | 1540 | 2.40 M | 109 | 703 | 11 | 212 |
| 18 | The Rhineland | 1.4 | 0.6 | 1818 | 2.62 M | 109 | 987 | 11 | 222 |
| 19 | Anatolia | 1.3 | 0.4 | 1501 | 2.27 M | 109 | 843 | 11 | 219 |
| 20 | Poland | 1.4 | 0.4 | 1537 | 2.22 M | 109 | 960 | 11 | 216 |
| 21 | France | 1.3 | 0.5 | 1510 | 2.05 M | 113 | 832 | 11 | 225 |
| 22 | The Valley of Mexico | 1.3 | 0.6 | 1431 | 2.01 M | 113 | 781 | 11 | 221 |
| 23 | Ayutthaya and Hạ Long Bay | 2.0 | 0.6 | 1375 | 1.84 M | 113 | 850 | 11 | 215 |
| 24 | The Nile | 1.6 | 0.5 | 1609 | 2.12 M | 110 | 1018 | 11 | 221 |

Bold: over the budget (2,500 draw calls, 3 M triangles); tickets P1 and P2. These pictures are now the visual baseline (`tests/release/baseline.json`).

- **Shader compile**: the first land's first frame took 31.5 s in software
  rendering. That frame compiles ~110 shader programs. In the game this
  happens behind the boot and loading screens (`warmShaders`,
  `compileAsync`). Later lands reuse most programs: 0.3–1.1 s.
- **Leaks** (`npm run test:leak`, 8 cycles of loading a land, playing and
  leaving): heap +0.75 MB per cycle after warm-up (limit 1.5),
  GPU geometries 1,168 → 1,163, textures 13 → 13, scene objects 7,658 → 7,658,
  shader programs 102 → 106. Nothing grows: `dispose()` between land loads works.

### Frame pacing and throttling

`npm run test:release:pacing`: the same play (running, a standing jump, a
full draw and a loosed arrow, sprinting, a Yaksha chasing) at 30, 60, 120
and 144 Hz, compared with 60 Hz:

| Rate | Worst difference from 60 Hz |
|---|---|
| 30 Hz | arrow range 2.1 % (was jump air time 5.1 %, fixed by bug 4) |
| 120 Hz | jump peak 2.5 % |
| 144 Hz | jump air time 3.0 % (one frame of rounding) |

With the CPU throttled 4× (Chrome DevTools' throttling, on top of software
rendering) the loop kept running with no errors. Below 20 FPS game time
slows by design: one frame counts for at most 50 ms, so a hitch never
teleports the hero or skips a hit.

### Relative asset paths

Bug 1 above. Also checked: every file loads from inside `app.asar` in the
packaged app (logo, fonts, animation clips, recorded sounds, a voice line
from `app.asar.unpacked`) with no failed requests.

## Browser suites

| Suite | What it plays | Result |
|---|---|---|
| `npm run test:deck` | Steam Deck legibility at 1280×800: title, settings, controls, codex, skills, events, challenges, the HUD in play, pause, inventory, journal, map. Valve's guideline is at least 9 px text. | Pass: 12 screens; smallest text 9 px (a star glyph), body text 10–12 px |
| `npm run test:story` | From Act V, the first secret-city chapter, to the last chapter, through the game's own systems | Pass (after fix 9): 82 chapters in order, 218 cutscenes, 82 Level Complete cards, 6 story choices, no page errors |
| `npm run test:campaign` | A new game in slot 1, all 100 levels from Level 1 to the last page, the way a player would: every checkpoint, story choices, the Level Complete card and its "Next level" button | Pass, 4 runs in a row: 100/100 levels in order, 300 ★, 209 checkpoints announced, 243 cutscenes, 6 choices, no page errors |
| `npm run test:browser` | The full suite: every land boots and plays, the WebGPU path, sounds, set pieces, factions, forts, trades, props | Pass: 90 checks, none failed |

Run one at a time on a machine without a GPU: two software-rendered games at once
ran this container out of memory, and the system killed one game's page (the test
then waits for a page that has gone). On a normal machine this is not a concern.

Three faults in the suites themselves were fixed on the way, so that they test the
game and not themselves: the story suite allowed 200 steps (the story now has 254);
the trial and assassination loops kept killing enemies after their step had
finished, which could kill the next chapter's target (the Erasure) before it was
logged; and both suites pressed E at a story character during the chapter's intro
cutscene, which the game never allows, so a talk already open could be turned into
accepting a mission. A step that cannot finish now fails the test instead of hanging it.

## Electron

| Check | Result |
|---|---|
| Unpacked Linux build (`electron-builder --linux dir`) boots from `app.asar` | Pass |
| Windows package (`electron-builder --win dir --x64`): `HELARROW.exe`, `app.asar`, voices, `steamworks.js` and `steam_api64.dll` unpacked | Built; runs only on Windows (checklist) |
| Background throttling off; minimise → paused and silent; restore → sound back | Pass |
| Focus loss (Alt-Tab) pauses a solo game; co-op never pauses | Pass |
| Fullscreen (F11, Alt+Enter) fills the screen and back | Pass |
| Window sizes 960×540 → 3440×1440; 960×540 minimum | Pass |
| 150 % display scaling: renderer draws at 1.5× | Pass |
| A second copy hands over and exits; a crashed page reloads and offers Safe Mode | Pass |
| Saves kept after a restart and when the local port changes | Pass |
| Release shell: no dev tools, no menu, sandboxed page | Pass |

The Windows package carries the native modules of every platform
(`koffi`, `steamworks.js` for Linux, macOS and FreeBSD too): about 22 MB of
the 673 MB folder that a Windows player never uses. Harmless; see ticket P4.

The smoke test (`npm run test:desktop`) and the packaged test were run again
on the final build, after every fix: all pass.

## Tickets for before the Gold Master

| # | Kind | Ticket |
|---|---|---|
| P1 | Performance | **Lanka Highlands: 2,543 draw calls** on High at 1080p (budget 2,500). Merge or instance its scattered props (the village and the tea terraces). |
| P2 | Performance | **Angkor Jungle: 3.05 M triangles** on High (budget 3 M). Lower the far-LOD jungle canopy, or cull it sooner. |
| P3 | Performance | **The main JavaScript chunk is 2.7 MB.** Fine from a local disk in the desktop build; slow on a first web visit. Split the lands' content out of it. |
| P4 | Size | Package only the Windows native modules into the Windows build (`files` filters for `koffi` and `steamworks.js`). |
| P5 | Verify | First-frame shader compile on low-end GPUs (Intel UHD, Steam Deck): time the loading screen of the first land on the hardware below; it must stay under ~10 s. |

## Hands-on checklists

### Hardware matrix (Windows, the Steam build from the beta branch)

Run on each: start → title → new game → 10 minutes in Bone Meadows → a siege
→ load Lanka Highlands and Angkor Jungle → quit. Note FPS (Steam overlay FPS
counter), load times, and anything odd.

| Machine | GPU (driver) | Settings | 1080p FPS | Load (s) | Notes |
|---|---|---|---|---|---|
| Minimum: 4-core CPU, 8 GB | Intel UHD 620 / Iris Xe | Low | ≥ 30 | | |
| Minimum: 4-core CPU, 8 GB | AMD Radeon Vega 8 (APU) | Low | ≥ 30 | | |
| Recommended: 6-core, 16 GB | NVIDIA GTX 1660 / RTX 2060 | High | ≥ 60 | | |
| Recommended: 6-core, 16 GB | AMD RX 580 / RX 6600 | High | ≥ 60 | | |
| High end | RTX 3080 / RX 6800, 144 Hz | Ultra | ≥ 120 | | |
| Steam Deck (Proton) | | Deck preset | ≥ 30 | | |

- [ ] Leave each running 1 hour: memory in Task Manager stays flat.
- [ ] Alt-Tab, minimise, Win+D during a fight: paused, silent; back: sound returns.
- [ ] Unplug/replug a controller mid-game; a Bluetooth headset connecting mid-game.

### Graphics back ends (ANGLE)

Electron on Windows draws WebGL through ANGLE on Direct3D 11 by default.
Start the game with each and play 5 minutes:

- [ ] Default (D3D11) on NVIDIA, AMD and Intel.
- [ ] `HELARROW.exe --use-angle=d3d9` (old drivers).
- [ ] `HELARROW.exe --use-angle=gl` (OpenGL).
- [ ] `HELARROW.exe --use-angle=vulkan`.
- [ ] Laptop with two GPUs: in Windows Graphics settings set HELARROW to
      "Power saving", then "High performance": it uses the chosen GPU
      (Settings → Graphics shows the renderer name), no black screen.
- [ ] An old driver (1+ year) on each vendor: the game starts; if WebGL fails
      it offers Safe Mode.

### Monitors and scaling

- [ ] 4K monitor at 100 %, 150 %, 200 % Windows scaling: HUD readable, sharp.
- [ ] Two monitors with different scaling (e.g. 4K at 150 % + 1080p at 100 %):
      drag the window across; it re-sharpens on each.
- [ ] Fullscreen on the second monitor; unplug it while the game runs.
- [ ] 21:9 and 32:9 ultrawide: nothing important at the far edges.
- [ ] 144 Hz and 240 Hz: smooth, arrows land the same as at 60 Hz.
- [ ] G-Sync/FreeSync on; V-sync forced off in the driver panel.

### Steam

- [ ] Overlay (Shift+Tab) opens in game; screenshots (F12) work.
- [ ] Achievements unlock (play the first chapter); stats show in the profile.
- [ ] Steam Cloud: save on PC A, continue on PC B; a conflict asks which to keep.
- [ ] Started from the .exe directly: Steam relaunches it.
- [ ] Offline mode: starts and plays.
- [ ] Rich presence shows the land; co-op invites through Steam friends.
- [ ] Uninstall leaves no files outside the save folder.

### First impressions and usability (real players)

Run the think-aloud kit in [`docs/playtest/`](playtest/README.md) with
5–8 players before the Gold Master: recruit, script, tasks, observation sheet
and survey. Then `node scripts/triage.mjs <sheets> <out>` turns every sheet
into bug, balance, performance and usability tickets, merges the same problem
from different players, and prints the Gold Master gate (no open S1 or S2
bug, no S1 performance ticket).

## Running it again

```
npm run build && npm test
npm run test:release:subpath
npm run test:release:sweep                  # screens, settings, save/load, menus, core loop
npm run test:release:pacing
npm run test:release:profile                # REPORT=dir for the table and pictures; UPDATE=1 for a new baseline
npm run test:leak
npm run test:browser                        # the full browser suite (long)
npm run desktop:prepare && (cd desktop && npm install && npx electron-builder --linux dir --publish never)
WM=openbox xvfb-run -a -s "-screen 0 3840x1600x24" npm run test:release:packaged
npm run test:desktop
npm run qa:windows
```
