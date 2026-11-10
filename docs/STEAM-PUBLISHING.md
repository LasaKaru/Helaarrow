# Publishing HELARROW on Steam (S1)

Everything the game needs for Steam is already in the repository: the
Steamworks bridge (steamworks.js, with its own matched `steam_api64.dll`),
achievements, stats, Steam Cloud, the overlay, rich presence, Steam relay
co-op and invites, and the store art. What is left is Steamworks setup on
the partner site, and uploading builds, which a GitHub Actions workflow
now does for you.

> **Security first.** Never put a Steam password in a file, a chat or a
> script. Uploads use a separate *builder* account whose saved Steam Guard
> login lives in a GitHub secret (step 5). If a password has been shared
> anywhere, change it and keep Steam Guard (the mobile authenticator) on.

## What you don't need from the Steamworks SDK zip

The SDK is for C++ games. HELARROW talks to Steam through steamworks.js,
which ships the Steam API library that matches its native module, and
electron-builder already unpacks it beside the game. Don't copy
`steam_api64.dll` from the SDK over it: a different version than
steamworks.js was built against can fail to load. Keep the SDK out of the
repository (its licence doesn't allow redistributing it); `.gitignore`
ignores `steamworks_sdk*/`.

From the SDK you may use, on your own PC:

- `tools/ContentBuilder/builder/steamcmd.exe`: for a manual upload (step 8)
  and to create the builder login (step 5).
- `tools/SteamPipeGUI.zip`: a GUI for manual uploads, if you prefer clicking.

## 1. Get the App ID

1. Finish the Steamworks onboarding: identity, tax and bank details (Valve
   verifies them; it can take a few days).
2. Pay the Steam Direct fee (US$100 per game, recouped after US$1,000 of
   sales). You get an **App ID**, for example 3200000.
3. Note the timing rules: the store page must be **Coming Soon for at least
   2 weeks** before release, and there is a **30-day wait** after paying the
   fee before you can release. Valve reviews the store page and the build
   (a few business days each).

## 2. Steamworks settings (partner site, your app › Edit Steamworks Settings)

**SteamPipe › Depots.** Steam creates the first depot (App ID + 1): make it
the Windows depot (Operating system: Windows, 64-bit). Add a second depot
for Linux / SteamOS if you want a native Steam Deck build (otherwise the
Deck runs the Windows build through Proton, which works too). Note both
depot ids.

**Installation › General Installation.** Install folder: `HELARROW`.
Launch options:

| Executable | Arguments | OS | Description |
|---|---|---|---|
| `HELARROW.exe` | | Windows | Play |
| `HELARROW.exe` | `--safe-mode` | Windows | Play in Safe Mode |
| `helarrow` | | Linux + SteamOS | Play (only with a Linux depot) |

For the Linux depot, under **Installation › Linux Runtime** choose
*Steam Linux Runtime 3.0 (sniper)*.

**Steam Cloud.** Turn it on with a byte quota of 100 MB and 200 files. The
game saves through the Steam Cloud API (`helarrow-*.json` files), so no
Auto-Cloud paths are needed.

**Stats & Achievements.** Enter the rows from `desktop/steam/achievements.csv`
(API name, display name, description, hidden) and the stats it names
(`STAT_*`, type INT). The game already unlocks them by those API names.
The icons go with each achievement.

**Steam Input.** Set the recommended controller configuration to the
gamepad template, with *Gyro to Joystick Camera* while the left trigger is
held. That gives Steam Deck players gyro aiming (docs/STEAM-COOP-GYRO-ARROWCAM.md).

**Community › Assets and Store page.** The capsules and library art are in
`desktop/steam/store/` (rendered by `scripts/steam-assets.mjs`).

Click **Publish** (the Publish tab) after changing settings; nothing takes
effect until then.

## 3. Put the ids in the repository

Either edit `desktop/steam/steampipe.json`:

```json
{ "appId": 3200000, "depots": { "windows": 3200001, "linux": 3200002 } }
```

or, on GitHub (Settings › Secrets and variables › Actions › **Variables**),
add `STEAM_APP_ID`, `STEAM_DEPOT_WINDOWS` and (optional) `STEAM_DEPOT_LINUX`.
Ids are not secret.

## 4. A builder account

Valve recommends uploading with an account that can do nothing else:

1. Create a new Steam account, for example `helao2_builder`, with its own
   email address. Keep Steam Guard on (email codes are fine).
2. In Steamworks › Users & Permissions, invite it to your partner group and
   give it only **Edit App Metadata** and **Publish App Changes To Steam**,
   for HELARROW only.

## 5. Save the builder login for GitHub

steamcmd remembers a Steam Guard login in `config/config.vdf`. Make it once
on your PC, then hand it to GitHub:

```bat
cd <SDK>\tools\ContentBuilder\builder
steamcmd.exe +login helao2_builder +quit
```

Type the password and the Steam Guard code when asked (once). Then, in
PowerShell in the same folder:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("config\config.vdf")) | Set-Clipboard
```

On GitHub, Settings › Secrets and variables › Actions › **Secrets**:

| Secret | Value |
|---|---|
| `STEAM_USERNAME` | `helao2_builder` |
| `STEAM_CONFIG_VDF` | the base64 text you just copied |

If an upload ever asks for a Steam Guard code again, repeat this step.

## 6. Upload a build

On GitHub: **Actions › Steam upload › Run workflow**.

- First tick **Dry run**: it builds Windows (and Linux, if ticked), checks
  the folders and writes the SteamPipe scripts (download them from the run
  as `steampipe-scripts`), but uploads nothing.
- Then run it for real. **Branch** defaults to `beta`: create that branch
  first in Steamworks › SteamPipe › Builds › *Manage branches* (give it a
  password to share it with testers). Leave it empty to upload without
  setting anything live.
- The build lands in Steamworks › SteamPipe › Builds, with the description
  `HELARROW <version> (<commit>)`.

What the workflow does: builds the Windows game folder on a real Windows
machine (the same build CI tests, with the Electron smoke test, signed when
signing is set up), builds the Linux folder, writes
`app_build_<appid>.vdf` and `depot_build_<depot>.vdf` with
`scripts/steampipe.mjs`, installs steamcmd, restores the builder login and
runs `steamcmd +login … +run_app_build … +quit`. The Spacewar test file
`steam_appid.txt` is excluded from every depot; instead each build folder
gets `steam_build.json` with your App ID.

**Automatic uploads.** Set the repository variable `STEAM_AUTO_UPLOAD` to
`true` and every release tag (`v1.2.3`, see docs/RELEASING.md) also goes to
Steam, live on `beta`.

### Voice packs as language depots (optional, W5)

The game ships recorded voices in nine languages (about 14 MB each). By
default all of them are in the main depots. To download only the player's
language:

1. In Steamworks › SteamPipe › Depots, add one depot per voiced language
   (Chinese Simplified, Chinese Traditional, Japanese, Spanish, French,
   Italian, Portuguese – Brazil, Hindi) and set its **Language** to that
   language.
2. Put the depot ids under `voiceDepots` in `desktop/steam/steampipe.json`
   (`"ja": 3200010`, …; 0 = keep that pack in the main depots).
3. Upload as usual. `scripts/steampipe.mjs` leaves those packs out of the
   Windows and Linux depots and writes one language depot each from
   `resources/app.asar.unpacked/web/voice/<lang>`.

A player without a language's pack hears the English takes under
translated subtitles, so nothing breaks if a depot is not installed.

### The demo and a Steam Playtest (W6, Phase 9)

Both are separate Steam apps with their own App ID and depots, uploaded by
the same pipeline:

- **Demo** (Next Fest): Steamworks › your app › *Demo* › create it. Put its
  App ID and depots under `"demo"` in `desktop/steam/steampipe.json` (or the
  repository variables `STEAM_DEMO_APP_ID`, `STEAM_DEMO_DEPOT_WINDOWS`,
  `STEAM_DEMO_DEPOT_LINUX`). The demo build is the first two lands and Act I–II
  (`npm run desktop:prepare:demo`).
- **Steam Playtest**: Steamworks › your app › *Playtest* › create it. Players
  press *Request access* on the store page and you let them in in waves
  (Steamworks › Playtest › *Access*), with no keys to hand out. Put its ids
  under `"playtest"` (or `STEAM_PLAYTEST_*`). It uploads the full game.

Run **Actions › Steam upload** with *app* set to `demo` or `playtest`, or by
hand: `node scripts/steampipe.mjs --app demo --windows desktop/dist/win-unpacked --branch beta`.
Voice packs stay inside the demo and playtest depots (no language depots).

## 7. Make it live

Steamworks › SteamPipe › Builds: find the build and set it live on
**default**. Scripts never do this; it is your decision. Before release,
only accounts with access (you, your partner group, keys you've generated)
can download it. Install it from your Steam library and check:

- Shift+Tab opens the overlay
- an achievement unlocks (banish a Yaksha)
- Settings shows Steam; your save appears on a second PC (Steam Cloud)
- Co-op Online › Host and invite Steam friends opens the invite dialog
- starting `HELARROW.exe` directly from the install folder hands over to
  Steam and comes back through it

## 8. Upload by hand (Windows, optional)

```bat
npm ci
npm run desktop:prepare
cd desktop && npm ci && npx electron-builder --win dir && cd ..
node scripts/steampipe.mjs --windows desktop\dist\win-unpacked --branch beta
<SDK>\tools\ContentBuilder\builder\steamcmd.exe +login helao2_builder +run_app_build "%CD%\build\steampipe\app_build_3200000.vdf" +quit
```

Add `--preview` to the `steampipe.mjs` line for a dry run (Steam checks
everything and uploads nothing).

## How the game behaves on Steam

- **App ID.** Steam passes it when it launches the game (`SteamAppId`).
  Started directly, the Steam build reads `steam_build.json` and asks Steam
  to relaunch it (Valve's `RestartAppIfNecessary`), so the overlay and
  ownership always work. Development builds keep using `steam_appid.txt`
  (480, Spacewar) and never relaunch.
- **Updates.** Steam updates the game; the built-in auto-updater turns
  itself off when Steam launched the game.
- **Without Steam** (itch.io, direct download), the same build runs
  DRM-free.

## Release checklist

- [ ] App ID, depots, launch options, Steam Cloud, achievements, Steam Input published (step 2)
- [ ] Builder account and the two GitHub secrets (steps 4–5)
- [ ] A build uploaded and tested from the Steam library (steps 6–7)
- [ ] Store page: capsules, at least 5 screenshots, trailer, descriptions, tags, system requirements
- [ ] Content survey, age ratings (IARC), price (see the pricing advice: US$9.99, or US$7.99–9.99 in Early Access)
- [ ] Coming Soon at least 2 weeks before release; wishlists from a demo or Next Fest (`--app demo`), early players through a Steam Playtest (`--app playtest`)
- [ ] Build review and store review requested in Steamworks
- [ ] Release date set; on the day, set the build live on default and press Release
