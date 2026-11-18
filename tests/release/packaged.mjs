// Release QA: the packaged desktop app (electron-builder's unpacked folder, the game inside app.asar).
//
//   npm run desktop:prepare && (cd desktop && npm install && npx electron-builder --linux dir --publish never)
//   xvfb-run -a -s "-screen 0 3840x1600x24" node tests/release/packaged.mjs
//
// APP=<path to the packaged executable> overrides desktop/dist/linux-unpacked/helarrow.
// Checks, against the shipped build rather than `npm start`:
//  - it boots to the title with no page errors, console errors or failed requests;
//  - its files load from the archive: the boot logo, fonts, animation clips, recorded sounds and a voice line
//    (the voices are unpacked beside the archive);
//  - minimising pauses a solo game and silences it; losing focus (Alt-Tab with a controller) does the same;
//  - background throttling is off, as the shell intends (the game pauses itself instead);
//  - fullscreen fills the screen, and windowed sizes from 800×600 to a 3440×1440 ultrawide keep the canvas and
//    camera matched to the window, and the window keeps its 960×540 minimum;
//  - at 150 % display scaling (DPR=1.5) the renderer draws at the display's density.
//  - it is a release shell: packaged, no menu bar (so no developer-tools shortcuts), Ctrl+Shift+I and F12 open
//    nothing, no test flags in the address, and the page is sandboxed with no Node.
import { _electron as electron } from 'playwright';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const exe = process.env.APP || path.join(root, 'desktop', 'dist', 'linux-unpacked', 'helarrow');
let failed = 0;
const results = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` · ${detail}` : ''}`);
  results.push({ name, ok, detail });
  if (!ok) failed++;
};

async function launch(extra = []) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-pkg-'));
  const app = await electron.launch({
    executablePath: exe,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...extra],
    env: { ...process.env, HELARROW_USER_DATA: userData, HELARROW_NO_STEAM: '1', HELARROW_TEST: '1' },
    timeout: 120000,
  });
  const win = await app.firstWindow({ timeout: 120000 });
  win.setDefaultTimeout(240000);
  const errors = [], consoleErrors = [], failedReq = [];
  win.on('pageerror', (e) => errors.push(e.message));
  win.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  win.on('requestfailed', (r) => failedReq.push(`${r.url()} ${r.failure()?.errorText}`));
  win.on('response', (r) => { if (r.status() >= 400) failedReq.push(`${r.status()} ${r.url()}`); });
  await win.waitForFunction(() => window.helarrow && window.helarrow.state === 'title', null, { timeout: 240000 });
  return { app, win, errors, consoleErrors, failedReq };
}

// A window manager (WM=openbox) makes minimising and fullscreen behave as on a real desktop; a bare virtual display has none.
if (process.env.WM) {
  spawn(process.env.WM, [], { detached: true, stdio: 'ignore' }).unref();
  await new Promise((r) => setTimeout(r, 1500));
}

const watchdog = setTimeout(() => {
  console.log('✗ timed out');
  process.exit(2);
}, 20 * 60 * 1000);

// --- 1. The shipped build at 100 % scaling -----------------------------------------------------------------
{
  const t0 = Date.now();
  const { app, win, errors, consoleErrors, failedReq } = await launch();
  check('boots to the title', true, `${((Date.now() - t0) / 1000).toFixed(1)} s to the title (software rendering)`);
  const assets = await win.evaluate(async () => {
    const base = new URL('./', location.href).href;
    const get = async (p) => { try { const r = await fetch(base + p); return r.ok ? (await r.arrayBuffer()).byteLength : -r.status; } catch (e) { return String(e); } };
    const man = await fetch(base + 'voice/en/manifest.json').then((r) => r.json()).catch(() => null);
    const clip = man ? Object.values(man.clips)[0].file : null;
    const logo = document.querySelector('img.studio-logo');
    await document.fonts.ready;
    return {
      origin: location.origin,
      logo: logo ? logo.naturalWidth : -1,
      fonts: ['Bangers', 'Permanent Marker'].map((f) => document.fonts.check(`16px "${f}"`)),
      clips: await get('anim/clips.json'),
      sfx: await get('sfx/impact.ogg'),
      voice: clip ? await get(`voice/en/${clip}`) : 'no manifest',
    };
  });
  check('files load from the archive', assets.logo > 0 && assets.fonts.every(Boolean) && assets.clips > 1000 && assets.sfx > 1000 && assets.voice > 1000, JSON.stringify(assets));
  const throttling = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getBackgroundThrottling());
  check('background throttling is off (the game pauses itself)', throttling === false, `getBackgroundThrottling() = ${throttling}`);
  // A release build: packaged, no menu (so no developer-tools shortcuts), no test flags in the page address,
  // the sandboxed renderer without Node, and the developer tools don't open from the keyboard.
  await win.keyboard.press('Control+Shift+I');
  await win.keyboard.press('F12');
  await win.waitForTimeout(800);
  const shell = await app.evaluate(({ app, BrowserWindow, Menu }) => {
    const w = BrowserWindow.getAllWindows()[0], prefs = w.webContents.getLastWebPreferences?.() ?? {};
    return { packaged: app.isPackaged, menu: Menu.getApplicationMenu() !== null, devtools: w.webContents.isDevToolsOpened(), url: w.webContents.getURL(), node: prefs.nodeIntegration, isolated: prefs.contextIsolation, sandbox: prefs.sandbox, windows: BrowserWindow.getAllWindows().length };
  });
  const page = await win.evaluate(() => ({ require: typeof window.require, process: typeof window.process }));
  check('a release shell: packaged, no menu, no dev tools, no test flags, sandboxed',
    shell.packaged && !shell.menu && !shell.devtools && !/[?&](syncload|nointro|safe|renderer|gpudetect)/.test(shell.url) && shell.node === false && shell.isolated === true && shell.sandbox === true && shell.windows === 1 && page.require === 'undefined' && page.process === 'undefined',
    `${JSON.stringify(shell)} · page sees require: ${page.require}, process: ${page.process}`);

  // Into a game.
  await win.evaluate(() => {
    const g = window.helarrow;
    g.startGame('campaign', 0);
    for (let k = 0; k < 6; k++) g.cutscene.abort();
  });
  await win.waitForFunction(() => window.helarrow.state === 'playing', null, { timeout: 120000 });
  await win.waitForTimeout(1500);

  // Minimise: hidden, paused, silent. (Without a window manager — a virtual display on CI — a window cannot be
  // minimised, so it is hidden instead, which the page sees the same way.)
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.minimize(); if (!w.isMinimized()) w.hide(); });
  await win.waitForTimeout(1500);
  const minimised = await win.evaluate(() => ({ hidden: document.hidden, state: window.helarrow.state, audio: window.helarrow.audio.ctx?.state ?? 'none' }));
  await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.show(); w.restore(); w.focus(); });
  await win.waitForFunction(() => window.helarrow.audio.ctx?.state === 'running', null, { timeout: 8000 }).catch(() => undefined);
  const restored = await win.evaluate(() => ({ hidden: document.hidden, audio: window.helarrow.audio.ctx?.state ?? 'none' }));
  // (With background throttling off, Electron keeps the page "visible" while minimised, so the game goes by focus.)
  check('minimising pauses and silences the game', minimised.state === 'paused' && minimised.audio !== 'running' && restored.audio === 'running',
    `minimised ${JSON.stringify(minimised)} · restored ${JSON.stringify(restored)}`);

  // Focus loss without a pointer lock (a controller player Alt-Tabs): paused and silent.
  await win.evaluate(() => { const g = window.helarrow; g.resume?.(); });
  await win.waitForTimeout(500);
  const before = await win.evaluate(() => window.helarrow.state);
  await win.evaluate(() => window.dispatchEvent(new Event('blur')));
  await win.waitForTimeout(500);
  const blurred = await win.evaluate(() => ({ state: window.helarrow.state }));
  check('losing focus pauses a solo game', before === 'playing' && blurred.state === 'paused', `${before} → ${blurred.state}`);

  // Fullscreen fills the screen; windowed sizes keep the canvas and the camera matched.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setFullScreen(true));
  await win.waitForFunction(() => innerWidth === screen.width, null, { timeout: 15000 }).catch(() => undefined);
  await win.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const full = await win.evaluate(() => ({ w: innerWidth, h: innerHeight, sw: screen.width, sh: screen.height, cw: window.helarrow.renderer.domElement.clientWidth, ch: window.helarrow.renderer.domElement.clientHeight }));
  check('fullscreen fills the screen', full.w === full.sw && full.h === full.sh && full.cw === full.w && full.ch === full.h, JSON.stringify(full));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setFullScreen(false));
  await win.waitForFunction(() => innerWidth < screen.width, null, { timeout: 15000 }).catch(() => undefined);
  await win.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const sizes = [];
  // The shell keeps the window at least 960×540 (smaller and the HUD crowds); asking for less gets the minimum.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setContentSize(800, 450));
  await win.waitForTimeout(800);
  const min = await win.evaluate(() => [innerWidth, innerHeight]);
  check('the window keeps its minimum size', min[0] >= 960 && min[1] >= 540, `asked 800×450, got ${min.join('×')}`);
  for (const [w, h] of [[960, 540], [1280, 720], [1280, 800], [1920, 1080], [2560, 1080], [3440, 1440]]) {
    await app.evaluate(({ BrowserWindow }, [w, h]) => { const b = BrowserWindow.getAllWindows()[0]; b.setContentSize(w, h); }, [w, h]);
    await win.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [w, h], { timeout: 15000 }).catch(() => undefined);
    // A frame presented after the resize (software rendering is slow at big sizes).
    await win.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const r = await win.evaluate(() => {
      const g = window.helarrow, c = g.renderer.domElement;
      return { iw: innerWidth, ih: innerHeight, cw: c.clientWidth, ch: c.clientHeight, bw: c.width, bh: c.height, pr: g.renderer.getPixelRatio(), aspect: +g.cam.camera.aspect.toFixed(3) };
    });
    const ok = r.cw === r.iw && r.ch === r.ih && Math.abs(r.aspect - r.iw / r.ih) < 0.01 && Math.abs(r.bw - Math.floor(r.iw * r.pr)) <= 1;
    sizes.push({ want: `${w}×${h}`, ...r, ok: ok && r.iw === w && r.ih === h });
  }
  check('windowed sizes 960×540 to a 3440×1440 ultrawide', sizes.every((s) => s.ok), sizes.map((s) => `${s.want}${s.ok ? '' : ` ✗ ${JSON.stringify(s)}`}`).join(' · '));
  check('no page errors, console errors or failed requests', !errors.length && !consoleErrors.length && !failedReq.length,
    [...errors, ...consoleErrors, ...failedReq].slice(0, 4).join(' | '));
  await app.close();
}

// --- 2. 150 % display scaling ------------------------------------------------------------------------------
{
  const { app, win, errors } = await launch(['--force-device-scale-factor=1.5']);
  const r = await win.evaluate(() => {
    const g = window.helarrow, c = g.renderer.domElement;
    return { dpr: devicePixelRatio, pr: g.renderer.getPixelRatio(), cw: c.clientWidth, bw: c.width, quality: g.settings.quality };
  });
  check('150 % display scaling draws at the display density', r.dpr === 1.5 && r.pr >= 1.5 - 1e-3 && Math.abs(r.bw - Math.floor(r.cw * r.pr)) <= 1 && !errors.length, JSON.stringify(r));
  await app.close();
}

clearTimeout(watchdog);
if (process.env.REPORT) fs.writeFileSync(path.join(process.env.REPORT, 'packaged.json'), JSON.stringify(results, null, 2));
console.log(failed ? `${failed} packaged-app check(s) failed` : 'All packaged-app checks passed');
process.exit(failed ? 1 : 0);
