# Quality, stability and long life (Q1–Q2, L1–L3, v0.13)

This covers the work that keeps HELARROW steady after release and gives
players a reason to come back:

| | What | Where |
|---|---|---|
| Q1 | Crash reports collected into a dashboard | `shared/crashdash.ts`, `server/telemetry.ts`, `scripts/crash-dashboard.mjs` |
| Q2 | Nightly playthroughs of all 45 levels, soak and memory-leak runs | `.github/workflows/nightly.yml`, `tests/browser/{campaign,soak,leak}.mjs` |
| L1 | Live events on the real calendar, limited-time challenges, community goals | `shared/liveEvents.ts`, `src/game/LiveEvents.ts`, `src/ui/EventsPanel.ts`, `server/community.ts` |
| L2 | New Game+ remix: remixed enemies, a fourth Warden phase, the Scribe’s Test | `shared/remix.ts`, `src/ai/EnemyManager.ts`, `src/ai/Boss.ts` |
| L3 | Photo mode sharing: Steam screenshots and weekly featured photos | `desktop/screenshots.cjs`, `shared/photoshare.ts`, `server/photos.ts` |

## Q1 · Crash dashboard

Players who turn on **Share errors** (opt-in, off by default) send error
batches to `/api/telemetry`. They are stored as daily JSON-lines files in
`TELEMETRY_DIR` (`data/telemetry/YYYY-MM-DD.jsonl`). Since 0.13 the game also
reports a **recovered crash**: when the crash guard (H2) starts in safe or
automatic recovery mode after a crash, the next boot sends one `crash` event
with the phase it died in, the build, and whether the player chose safe mode.

The dashboard (`renderDashboard` in `shared/crashdash.ts`) shows:

- the crash-free session rate, overall and per build;
- errors per day for the last 30 days;
- the top error signatures (message plus the first stack frame), with the
  builds and GPUs each one was seen on;
- a split by GPU family (taken from the ANGLE renderer string) and platform;
- the latest nightly QA results (campaign, soak and leak) when available.

It can be viewed in three ways:

| How | Command or URL |
|---|---|
| Live, on the game server | `https://your-server/admin/crashes?key=TELEMETRY_KEY` (HTML) |
| JSON for other tools | `https://your-server/api/telemetry/dashboard?key=TELEMETRY_KEY` |
| Offline, from copied files | `npm run dashboard -- --telemetry data/telemetry --qa reports --out reports/dashboard.html` |

Without `TELEMETRY_KEY` the admin pages answer only on localhost. On start
the server replays the last 30 days of files, so the dashboard survives
restarts. `QA_DIR` points the live dashboard at a folder of nightly reports
(`campaign.json`, `soak.json`, `leak.json`).

## Q2 · Nightly playthroughs and memory-leak runs

The nightly workflow (I4, extended in Q2) runs every night at 20:17 UTC and
can be started by hand (**Actions → Nightly QA → Run workflow**):

| Job | What it does | Fails when |
|---|---|---|
| Campaign bot | Plays all 45 levels of the level plan (`docs/LEVELS.md`) with the test bot | a level does not finish, or the page throws |
| Story | Plays the story chapters end to end | a chapter stalls |
| Soak | An hour of play across lands, sieges and menus | FPS or memory drift past their limits |
| Leak | Repeats a full play cycle and measures what it leaves behind (below) | anything grows every cycle |
| Dashboard | Downloads the reports above and builds `reports/dashboard.html` (an artifact) plus a step summary | — |

**The leak run** (`npm run test:leak`) plays the same cycle again and again:
travel to another land and back, a 40-Yaksha fight, 60 arrows, every menu,
photo mode, crow form, then save, quit to the title and load. After each
cycle it forces garbage collection and samples the JS heap, Three.js
geometries, textures and shader programs, scene objects, and DOM nodes. After
the warm-up cycles a least-squares fit must stay under `LEAK_MB_PER_CYCLE`
for the heap, and the other counts must not climb every cycle.

| Variable | Default | |
|---|---|---|
| `LEAK_CYCLES` | 8 | measured cycles (nightly input `leak_cycles`) |
| `LEAK_WARMUP` | 2 | cycles ignored while caches fill |
| `LEAK_MB_PER_CYCLE` | 1.5 | the heap growth allowed per cycle |
| `REPORT` | `test-results` | where `leak.json` and `leak.md` go |

Locally, a 3-cycle run measured +0.8 MB of heap per cycle. Geometries (978),
textures (8) and scene objects (6,780) stayed flat.

## L1 · Live events and seasons

Twelve events follow the **real-world calendar**. Lunar festivals are worked
out from the moon (mean synodic month, checked against published dates), so
the calendar never needs updating. Dates for 2027:

| Event | 2027 (UTC) | In-game festival | Community goal | Reward |
|---|---|---|---|---|
| Seollal — the Lunar New Year | 5–9 Feb | — | banish 300,000 Yakshas | Seal of the First Sunrise, 400 ◆ |
| Hanami — Blossom Viewing | 27 Mar–9 Apr | — | 150,000 headshots | Seal of the Falling Petal, 350 ◆ |
| Aluth Avurudu | 12–16 Apr | — | banish 300,000 Yakshas | Seal of the Auspicious Hour, 450 ◆ |
| Yeondeunghoe — Lotus Lanterns | 7–14 May | Yeondeung | 120,000 ink reactions | Seal of the Lotus Lantern, 350 ◆ |
| Vesak | 18–24 May | Vesak | banish 500,000 Yakshas | Seal of the Vesak Lantern, 500 ◆ |
| Poson | 17–22 Jun | — | 40,000 missions | Seal of Mihintale, 400 ◆ |
| Tanabata | 6–8 Jul | Tanabata | 200,000 perfect arrows | Seal of the Star River, 300 ◆ |
| Esala Perahera | 8–19 Jul | Perahera | banish 600,000 Yakshas | Seal of the Tusker, 600 ◆ |
| Obon | 13–16 Aug | Obon | banish 300,000 Yakshas | Seal of the Returning Lantern, 400 ◆ |
| Chuseok — the Harvest Moon | 13–17 Sep | Chuseok | banish 300,000 Yakshas | Seal of the Harvest Moon, 400 ◆ |
| Deepavali | 29 Oct–1 Nov | — | 150,000 ink reactions | Seal of the Thousand Lamps, 450 ◆ |
| The Long Night | 20 Dec–3 Jan | — | banish 400,000 Yakshas | Seal of the Butter Lamp, 500 ◆ |

- **Limited-time challenges:** each event has three (for example "Banish 120
  Yakshas in the Joseon Valley"). They are fed by the same counters as the
  daily challenges, so any land or mode counts unless the challenge names a
  land. Finishing all three gives the seal and the shards once per year.
- **In-game festivals:** while an event runs, its festival plays whatever the
  in-game season is.
- **Community goals:** everyone's contributions add up on the server.
  The game batches them and sends them once a minute. Offline, they wait
  and your own share still shows. The server takes at most
  `COMMUNITY_DAILY_CAP` (2,000) per install per day and only accepts
  contributions while the event runs (plus one hour of grace).
- **Events panel:** **Events** in the title and pause menus lists what is on
  now (time left, challenge progress, the community bar and your share),
  what is coming next, and the seals you hold. A toast announces an event
  the first time you play during it.

Event names, blurbs and challenge texts are English for now. The panel's
headings and buttons are translated.

Server: `GET /api/community?runs=<run>,<run>` and
`POST /api/community {id, run, add}`, stored in `COMMUNITY_FILE`
(`data/community.json`). The contribution id is a random install id kept
only for the daily cap.

## L2 · New Game+ remix

New Game+ cycles (F21) are now **remixed** by a seed taken from the
save's NG+ level and the spawn point:

- **Enemy placements:** a share of every spawn changes kind (25% in NG+1,
  +10% per level, at most 55%) and moves up to 5 m to a spot on the ground
  that is clear of colliders. From NG+2 some Yakshas bring escorts.
- **Wardens:** in New Game+ every Warden has a **fourth phase, Ink
  Unbound**, at the last quarter of its health. Both arena events turn at
  once, it rages faster, its weak point moves every 5 s, and it calls two
  brute echoes at 60% health. Its cinematic kneel now comes at the end of
  phase four.
- **The Scribe’s Test:** an optional difficulty you choose when starting New
  Game+ (the second chip on a finished save card). Yakshas have +35% health
  and hit 40% harder, the perfect-draw window is 40% tighter, there is no
  healing out of combat, and falling with no ally to revive you costs a tenth
  of your shards. Shards and XP pay ×1.5, and each Warden beaten gives a
  Scribe seal. The save card shows "✒ Scribe’s Test".

Ascension (G16) is separate and stacks on top. Its tenth rule was called "The
Scribe’s Test" before 0.13. It is now **No Second Draft**, so the two are not
confused.

## L3 · Photo mode sharing

**Steam screenshots (desktop):** in the desktop build, **📷 Capture** in photo
mode writes a full-size PNG to `Pictures/HELARROW/`. When Steam is running,
the picture is also added to the player's **Steam screenshot library**,
tagged with the land it was taken in. From there Steam's own uploader can
share it to the community, friends or social sites.

steamworks.js has no screenshot calls, so `desktop/screenshots.cjs` calls
Steam's flat C API (`SteamAPI_ISteamScreenshots_AddScreenshotToLibrary` and
`SetLocation`) through [koffi](https://koffi.dev/), using the `steam_api`
library that steamworks.js has already loaded. koffi is an optional
dependency and is unpacked from the app archive. Without it, or without
Steam, the file is still saved. The browser build downloads the picture as
before.

**Weekly featured photos:** the weekly photo contest (G20) already scores
every capture against the week's theme. In photo mode, **🏆 Submit my best**
sends your best picture of the week to the server: a small JPEG (≤ 64 KB),
its score and your name. **🖼 Featured photos** opens the gallery of this week's six
best approved photos, one per player, and last week's winners.

- Submissions wait for a **moderator** by default. Open
  `/admin/photos?key=PHOTO_KEY` (or `TELEMETRY_KEY`; localhost only when
  neither is set) to approve or remove them. Set `PHOTO_AUTOAPPROVE=1` to
  skip moderation (not recommended for a public server).
- Each player keeps one entry per week (the higher score wins, and a new
  photo needs approving again). Posts are rate-limited, and weeks older than
  three are pruned. Data is stored in `PHOTOS_FILE` (`data/photos.json`).

## Server environment variables added in 0.13

| Variable | Default | Purpose |
|---|---|---|
| `QA_DIR` | none | Nightly QA reports shown on `/admin/crashes` |
| `COMMUNITY_FILE` | `data/community.json` | Community goal totals |
| `PHOTOS_FILE` | `data/photos.json` | Featured photo submissions |
| `PHOTO_KEY` | `TELEMETRY_KEY` | Key for `/admin/photos` |
| `PHOTO_AUTOAPPROVE` | off | `1` features photos without moderation |

## Tests

- Unit tests: `tests/crashdash.test.ts`, `tests/liveEvents.test.ts`
  (calendar against known dates, the client, the server and its cap),
  `tests/remix.test.ts`, `tests/photoshare.test.ts`.
- Browser check 15, "Long life", in `tests/browser/run.mjs`. It opens the
  events panel, checks remixed kinds, moved spawns and NG+2 escorts, takes a
  Warden into phase four (echoes and a moving weak point), and opens the
  featured gallery.
- Steam screenshots have been checked only as far as the symbols:
  `libsteam_api` exports all three functions, and the code without Steam
  is covered by tests. Adding a picture to the library needs Steam running,
  so test that by hand on a Steam build (see `docs/QA-WINDOWS.md`).
