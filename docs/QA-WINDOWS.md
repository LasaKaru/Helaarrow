# HELARROW — Windows QA report (H5)

This report covers the Windows desktop build: the hardening done, what was tested automatically and how, the bugs found and fixed, and the checklist to run by hand on real Windows PCs before release.

> **Scope note.** The automated runs below were made on Linux. That covers the Electron app itself (the same code that ships on Windows) under a virtual display, packaging a Windows build, and Windows-specific static checks. Anything that needs real Windows (installer, SmartScreen, the Windows GPU drivers, Steam overlay) is in the hands-on checklist at the end. `npm run test:desktop` runs the same desktop checks on a Windows PC or a Windows CI runner.

## Automated results

| Area | How | Result |
| --- | --- | --- |
| Unit tests | `npm test` (97 files) | ✓ 431 passed |
| Type check | `npm run typecheck` | ✓ clean |
| Windows paths and code | `npm run qa:windows` | ✓ 706 tracked files and 1,021 built files: no reserved names, forbidden characters, case clashes or Windows-only code patterns. The longest installed path is 147 of 260 characters |
| Desktop app | `npm run test:desktop` (real Electron 33 under a virtual display) | ✓ window opens · desktop bridge · plays and saves · Alt+Enter fullscreen · a second copy hands over · a crashed page reloads and offers Safe Mode · log and launch state written · saves kept after a restart · saves restored when the port changes · no page errors |
| Windows package | `electron-builder --win dir` on Linux | ✓ `win-unpacked/HELARROW.exe` with app.asar (game, icon, Steam DLLs for 64-bit Windows unpacked). The NSIS installer and setting the icon inside the .exe need Windows or Wine (see below) |
| Every land | QA sweep on the production build, served by the desktop server: all 12 lands | ✓ 0 errors. In each land: load, move and sprint, jump, draw and loose, all four inks, weapon switching and melee, crow form, two powers, every panel (inventory, journal, skills, codex, challenges, map), settings, controls, wardrobe, photo mode, a vehicle, Get unstuck, back to title |
| Other modes | The same sweep | ✓ Continue from a save, Endless Siege, Tutorial (start and skip), Map Editor, Intro |
| Browser suite | `npm run test:browser` | ✓ terrain parity for all lands, a siege running in every land, no page errors, WebGPU |
| Crash recovery | Browser test that breaks systems on purpose | ✓ a throwing background system is paused · a frame loop that keeps failing shows the recovery screen · Keep playing works · lost WebGL context restores · Save and restart returns to the slot · unclean exit offers Safe Mode · Safe Mode applies without saving over settings |

## Bugs found and fixed

| Severity | Bug | Fix |
| --- | --- | --- |
| **Critical** | **Saves and settings were lost on every restart of the desktop app.** The built-in server took a random port each launch, and the page's local storage belongs to its address, port included. | The shell reuses its port across launches (`launch.json`). Every `helarrow.*` key is also mirrored to `storage.json` in the user-data folder and restored into a fresh storage, with a toast. Verified by restarting, and by forcing a different port. |
| High | A second launch still started a second game server before quitting. | Returns straight away when the single-instance lock is not ours. |
| High | If the server's port was taken, the shell crashed (an unhandled `'error'` event). | `startServer` rejects, and the shell retries on a free port. The standalone server prints a clear message. |
| High | A crashed page left a white window. A frozen page left the app hung with no way out. | The page is reloaded (with the Safe Mode offer); after three crashes in two minutes a dialog appears. A page frozen for 12 s gets a wait / reload / Safe Mode / quit dialog. |
| High | A land that failed to build left the loading screen up forever. | The build retries once, then shows the recovery screen (H2). |
| Medium | A malformed `%` escape in a URL threw inside the server's request handler. | It answers 400. |
| Medium | Leaderboards, Workshop maps and clans were written in place, so a crash mid-write could corrupt them. | Written to a temporary file and swapped in, with a copy fallback when Windows antivirus briefly locks the old file. |
| Medium | `.webp`, `.jpg`, audio and `.wasm` files were served as `application/octet-stream` (the new HelaO2 logo is `.webp`). | Proper MIME types. |
| Medium | After a GPU reset, Chromium could block WebGL for the page for the rest of the session. | `disableDomainBlockingFor3DAPIs`. Three GPU-process crashes start the next launch in Safe Mode. |
| Medium | Windows does not count controller input as activity, so the display could sleep mid-game on a gamepad. | The display stays awake while the game window has focus. |
| Low | The window could reopen off-screen after a monitor was unplugged, and showed a white flash at start. | Bounds are checked against the connected displays, and the window shows only once painted. |
| Low | Dual-GPU laptops could render on the slow integrated GPU. | `force_high_performance_gpu`. |
| Low | The app and installer used Electron's default icon and had no installer settings. | `desktop/build/icon.ico` and `icon.png`, an NSIS install that lets you choose the folder, Start-menu and desktop shortcuts, saves kept on uninstall, and HelaO2 as publisher and copyright holder. |

## How to repeat the runs

```bash
npm test && npm run typecheck
npm run desktop:prepare && (cd desktop && npm install)
npm run qa:windows
npm run test:desktop                    # on Windows; on Linux: xvfb-run -a npm run test:desktop
npm run test:browser
cd desktop && npx electron-builder --win   # on Windows: NSIS installer + win-unpacked in desktop/dist
```

## Hands-on Windows checklist (before each release)

Test on at least: Windows 10 22H2 and Windows 11 (current), one NVIDIA, one AMD and one Intel-iGPU machine, and one 1366×768 laptop at 125 % scaling.

**Install and launch**
- [ ] The installer runs. SmartScreen shows HelaO2 once the build is code-signed (unsigned builds show "Unknown publisher"). You can choose the folder; shortcuts appear on the desktop and in the Start menu.
- [ ] First launch: the HelaO2 card shows, then the intro, then the title. The Windows firewall prompt appears only if `HELARROW_LAN=1`.
- [ ] Uninstall removes the program but keeps saves in `%APPDATA%\helarrow-desktop`. Reinstalling picks the saves up again.

**Window and input**
- [ ] Alt+Enter and F11 toggle fullscreen. Alt+Tab out and back: no stuck keys, and the mouse is captured again on click.
- [ ] Two monitors: move the window to the second one, quit and relaunch. Unplug that monitor and relaunch: the window is on-screen.
- [ ] Display scaling at 100 %, 125 % and 150 %: the HUD is crisp and readable, nothing is cut off.
- [ ] Xbox and PlayStation controllers (USB and Bluetooth): button glyphs match. Play 15 minutes on the pad alone; the screen never sleeps.

**Stability**
- [ ] One hour of play on the iGPU laptop: no crash, and the lag guard steps graphics down with a toast if needed.
- [ ] Sleep and resume, and lock and unlock, in the middle of a fight: the game carries on, or shows "Restoring graphics…" and recovers.
- [ ] End the process in Task Manager, then relaunch: the "did not close properly" card offers Safe Mode.
- [ ] *Settings › Troubleshooting*: Fix lag now, Reset graphics, Get unstuck, Restart in Safe Mode, Check saves, Copy diagnostics and Open log folder all work. `main.log` is in `%APPDATA%\helarrow-desktop\logs`.

**Saves and Steam**
- [ ] Save, quit, relaunch: Continue is offered. With another program on the game's port (`netstat -ano`), relaunch: the saves come back and the "restored" toast shows.
- [ ] With Steam: the overlay (Shift+Tab), achievements, rich presence, and Steam Cloud between two PCs, including the conflict screen.
- [ ] A Steam Deck build (Proton) still runs: the Deck profile is offered.

## Known limits

- The Windows installer (NSIS) and setting the icon and version info inside `HELARROW.exe` need Windows (or Wine). Since I1, GitHub Actions builds the installer on a Windows machine on every push, and runs `qa:windows` and the desktop smoke test there too (see [`RELEASING.md`](RELEASING.md)). On Linux, `--win dir -c.win.signAndEditExecutable=false` builds a runnable `win-unpacked` with Electron's default icon.
- Code signing is not set up. Without it, SmartScreen warns about an unknown publisher until the build earns reputation.
