# HELARROW — desktop build

An [Electron](https://www.electronjs.org/) shell around the web game. The game
server (rooms, dedicated simulation, leaderboards, the Workshop) runs inside the
app, so the desktop build plays fully offline and can host LAN co-op (friends on
the same network open `http://<your-ip>:<port>/` in a browser). Steamworks is optional: without Steam (or without the
`steamworks.js` package) everything still runs, DRM-free.

## Build and run

```bash
# from the repository root
npm install
npm run desktop:prepare        # builds the web client, bundles the server into desktop/

cd desktop
npm install                    # electron, electron-builder, steamworks.js (optional)
npm start                      # run it
npm run dist                   # installers in desktop/dist (NSIS, DMG, AppImage)
```

Environment switches:

| Variable | Effect |
| --- | --- |
| `HELARROW_LAN=1` | Bind the built-in server to all interfaces so LAN friends can join your rooms |
| `HELARROW_PORT=8787` | Fixed port (default: a free one) |
| `STEAM_APP_ID=…` | Steam app id (otherwise `steam_appid.txt`, which ships as 480 = Spacewar for testing) |
| `HELARROW_NO_STEAM=1` | Skip Steam even when it is available |

Saves, settings and progress live in the page's local storage; leaderboards
and Workshop maps for the built-in server are written to the app's user-data
folder.

## Security

The page runs with `contextIsolation`, `sandbox` and no Node integration. The
only bridge is `window.helarrowNative` from `preload.cjs` (Steam achievements,
rich presence, fullscreen, quit). Navigation away from the local server is
blocked and external links open in the system browser.

## Steamworks checklist

1. Create the app in Steamworks and put its id in `steam_appid.txt` (or set `STEAM_APP_ID`).
2. Add the achievements below with exactly these **API names**; the game unlocks
   them through `unlockAchievement(id)` the moment the in-game achievement pops.
3. Rich presence: add a `status` key (the game sets text like
   "Endless Siege · Lanka Highlands · online").
4. Build depots from `desktop/dist/*-unpacked` (or the per-platform folders) and
   upload with `steamcmd` / ContentBuilder.
5. Steam Deck: the game has full gamepad parity and a Deck-friendly layout; set
   the controller configuration to "Gamepad".

| API name | Name | Unlocks when |
| --- | --- | --- |
| `first-stroke` | First Stroke | Banish your first Yaksha |
| `hundred` | Hundred Strokes | Banish 100 Yakshas |
| `ink-storm` | Ink Storm | Banish 1,000 Yakshas |
| `eye` | Eye of the Archer | Land 100 headshots |
| `calligrapher` | Calligrapher | Loose 200 perfect-draw arrows |
| `alchemist` | Alchemist | Set off 50 ink reactions |
| `flowing` | Flowing Brush | Chain an ink combo of ×5 |
| `blue-again` | Blue Again | Reclaim a banner site |
| `all-blue` | Every Banner Blue | Reclaim 9 banner sites |
| `wardenbreaker` | Wardenbreaker | Defeat a Zone Warden |
| `three-lands` | Lord of Three Lands | Defeat three Zone Wardens |
| `giant-slayer` | Giant Slayer | Bring down the walking Colossus |
| `mask-collector` | Mask Collector | Shatter 25 Sanni masks |
| `helping-hand` | Helping Hand | Complete 10 missions |
| `scroll` | The Scroll Is Finished | Complete the story |
| `artisan` | Artisan | Craft or upgrade 20 times |
| `masterwork` | Masterwork | Upgrade a piece of gear to +5 |
| `freerunner` | Freerunner | Vault, mantle, climb or wall-run 100 times |
| `wall-walker` | Wall Walker | Wall-run 25 times |
| `hard-landing` | Hard Landing | Roll out of 10 long falls |
| `road-trip` | Road Trip | Travel 10 km by vehicle |
| `clouds` | Above the Clouds | Fly a balloon 100 m above the ground |
| `river` | River Crossing | Swim for 30 seconds |
| `night-mail` | Night Mail | Ride the Nine Arch train |
| `shutterbug` | Shutterbug | Capture 5 photos |
| `sigil-scribe` | Sigil Scribe | Cast 25 Brush Sigils |
| `world-painter` | World Painter | Paint 20 bridges or vines |
| `unbroken` | Unbroken | Reach wave 20 in Endless Siege |
| `master` | Master of the Brush | Raise a hero to level 30 |
| `six-paths` | Six Paths | Play as all six heroes |
| `devotion` | Daily Devotion | Complete 10 challenges |
| `festival` | Festival Lights | Take part in Vesak or the Perahera |
| `archivist` | Archivist | Fill half of the Lore Codex |
| `stormcaller` | Stormcaller | Chain an ink combo of ×10 (hidden) |
