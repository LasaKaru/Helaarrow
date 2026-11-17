# Releasing HELARROW

## Automatic builds (I1)

GitHub Actions builds and tests the game on every push. No Windows PC is needed.

| Workflow | When | What it does |
| --- | --- | --- |
| `CI` (`.github/workflows/ci.yml`) | Every push and pull request | Linux: type check, unit tests, Windows path and code checks. Linux: the browser suite in real Chromium. Windows (after the unit tests pass): builds the game and the desktop shell, runs `qa:windows` and the Electron smoke test, then builds the NSIS installer. |
| `Release` (`.github/workflows/release.yml`) | A tag like `v1.2.0`, or *Run workflow* with a version | The same checks, then the Windows installer stamped with that version, uploaded to a **draft** GitHub Release. |
| `Windows build` (`.github/workflows/windows-build.yml`) | Called by the two above | The Windows job itself. |

**Download a test build:** open the run on the repository's *Actions* tab and download the `HELARROW-Windows-…` artifact. It holds `HELARROW-Setup-<version>.exe`, kept for 3 days (if the account's artifact storage is full, the build still passes and warns).

## Making a release

0. **Before the first Steam release, and before each Gold Master:** run the release QA in [RELEASE-QA.md](RELEASE-QA.md) (the automated `test:release:*` tests, the hardware and ANGLE checklists, and a think-aloud playtest round from [playtest/](playtest/README.md) triaged with `npm run triage`). The Gold Master gate is no open S1 or S2 bug and no S1 performance ticket.
1. Add the player-facing notes for the new version at the top of `shared/changelog.ts`, and set the version with `node scripts/set-version.mjs 1.2.0`. They are shown in-game as *What's new* after the update, and the release fails its tests without them. Commit and push, and make sure `CI` is green on that commit.
2. Tag it and push the tag:
   ```bash
   git tag v1.2.0
   git push origin v1.2.0
   ```
   Or open *Actions › Release › Run workflow* and type the version.
3. When the run finishes, open *Releases*. A draft **v1.2.0** holds the installer, its `.blockmap` and `latest.yml`.
4. Write the release notes and press **Publish release**. Publishing is the rollout switch: the desktop auto-updater only sees published releases.

**How players get it:** installed copies check for a new published release about 20 seconds after launch and every 4 hours. They download it in the background and install it on restart; the title screen offers *Restart to update* (I2). Steam copies are updated by Steam instead: the **Steam upload** workflow uploads the same build to the Steam depots (docs/STEAM-PUBLISHING.md); with `STEAM_AUTO_UPLOAD` set, tags do it automatically.

The version comes from the tag (`scripts/set-version.mjs` stamps `package.json` and `desktop/package.json` during the build), so there is no need to bump versions by hand. Pre-release tags such as `v1.3.0-beta.1` work too.

## Signing

Releases are code-signed automatically once signing is set up (see [SIGNING.md](SIGNING.md)). Pushes build unsigned.

## Building by hand

On a Windows PC, double-click `build-windows.bat`. It builds the installer, signed if `desktop\signing.env` is filled in, into `desktop\dist`. The same steps by hand:

```bash
npm ci && npm run desktop:prepare
cd desktop && npm ci
node build/dist.cjs            # desktop/dist/HELARROW-Setup-<version>.exe (signed when HELARROW_SIGN is set)
```

On Linux or macOS without Wine, `npx electron-builder --win dir --x64 -c.win.signAndEditExecutable=false` builds a runnable `win-unpacked` folder (with Electron's default .exe icon).
