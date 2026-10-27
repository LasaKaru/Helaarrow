# Releasing HELARROW

## Automatic builds (I1)

GitHub Actions builds and tests the game on every push. No Windows PC is needed.

| Workflow | When | What it does |
| --- | --- | --- |
| `CI` (`.github/workflows/ci.yml`) | Every push and pull request | Linux: type check, unit tests, Windows path and code checks. Linux: the browser suite in real Chromium. Windows (after the unit tests pass): builds the game and the desktop shell, runs `qa:windows` and the Electron smoke test, then builds the NSIS installer. |
| `Release` (`.github/workflows/release.yml`) | A tag like `v1.2.0`, or *Run workflow* with a version | The same checks, then the Windows installer stamped with that version, uploaded to a **draft** GitHub Release. |
| `Windows build` (`.github/workflows/windows-build.yml`) | Called by the two above | The Windows job itself. |

**Download a test build:** open the run on the repository's *Actions* tab and download the `HELARROW-Windows-…` artifact. It holds `HELARROW-Setup-<version>.exe`, kept for 14 days.

## Making a release

1. Make sure `CI` is green on the commit you want to ship.
2. Tag it and push the tag:
   ```bash
   git tag v1.2.0
   git push origin v1.2.0
   ```
   Or open *Actions › Release › Run workflow* and type the version.
3. When the run finishes, open *Releases*. A draft **v1.2.0** holds the installer, its `.blockmap` and `latest.yml`.
4. Write the release notes and press **Publish release**. Publishing is the rollout switch: the desktop auto-updater only sees published releases.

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
