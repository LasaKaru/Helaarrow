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
only bridge is `window.helarrowNative` from `preload.cjs` (Steam achievements
and stats, Steam Cloud saves, rich presence, fullscreen, quit). Navigation away from the local server is
blocked and external links open in the system browser.

## Steamworks checklist

1. Create the app in Steamworks and put its id in `steam_appid.txt` (or set `STEAM_APP_ID`).
2. Achievements and stats: run `npm run steam:achievements` and enter the rows
   from `desktop/steam/achievements.csv` (or `.json`) on the partner site —
   all of them, with exactly these upper-case **API names** (`first-stroke` →
   `FIRST_STROKE`), the hidden flag for secret ones, and the listed `STAT_*`
   integer stats as progress stats. The game unlocks an achievement the moment
   it pops in game, re-sends every unlocked one at start-up (so progress made
   offline or before Steam was linked catches up), and mirrors the lifetime
   stats about once a minute.
3. Steam Cloud: enable it with a quota of 3 files × 1 MB. Each save slot is
   written to `slot0.json`–`slot2.json` after it saves locally; at start-up any
   slot whose cloud copy is newer replaces the local one, and a slot deleted
   on another machine leaves a small tombstone so it is not brought back.
   (Browser players get the same thing by hand: Save slots › Export / Import.)
4. Rich presence: add a `status` key (the game sets text like
   "Endless Siege · Lanka Highlands · online").
5. Build depots from `desktop/dist/*-unpacked` (or the per-platform folders) and
   upload with `steamcmd` / ContentBuilder.
6. Controllers: the game has full gamepad parity and a Deck-friendly layout; set
   the controller configuration to "Gamepad". Prompts follow the connected pad
   (Xbox / Steam Deck letters, PlayStation shapes, Nintendo letters) or the
   choice in Controls › Button prompts. Hold LB for powers and items, hold
   View for the stealth tools (whistle, stone, pet); a tap on View opens the map.
