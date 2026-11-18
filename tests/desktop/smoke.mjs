// Desktop smoke test (H5): drives the real Electron app on Windows, macOS or Linux.
//
//   npm run desktop:prepare && (cd desktop && npm install)
//   npm run test:desktop                      # Windows / macOS
//   xvfb-run -a npm run test:desktop          # Linux without a display
//
// ELECTRON_PATH=<electron binary> overrides the one in desktop/node_modules.
// Checks: the window and bridge, the auto-updater's bridge (I2), a game started and saved, Alt+Enter, a
// second copy handing over, recovery from a crashed page (with the Safe Mode
// offer), the log and launch state, saves kept across a restart, and saves
// restored from the shell's copy when the usual port is taken.
import { _electron as electron } from 'playwright';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const appDir = path.join(root, 'desktop');
const require = createRequire(path.join(appDir, 'package.json'));
const exe = process.env.ELECTRON_PATH || require('electron');
const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'helarrow-smoke-'));
// HELARROW_TEST: the shell logs instead of opening dialogs (nobody can click them on CI).
const env = { ...process.env, HELARROW_USER_DATA: userData, HELARROW_NO_STEAM: '1', HELARROW_TEST: '1' };
// Software GL keeps it running on CI machines without a GPU; root on Linux needs --no-sandbox.
const args = [...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', appDir];

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` · ${detail}` : ''}`);
  if (!ok) failed++;
};

// Never hang (I1): each step has a time limit, and a watchdog ends the run and says where it stuck.
let current = 'start';
let openApp = null;
const step = (label) => {
  current = label;
  console.log(`… ${label}`);
};
const within = (promise, ms, label) => Promise.race([
  promise,
  new Promise((_, reject) => setTimeout(() => reject(new Error(`timed out after ${ms / 1000} s: ${label}`)), ms).unref()),
]);
const watchdog = setTimeout(() => {
  console.log(`✗ the desktop test hung at: ${current}`);
  try { openApp?.process().kill(); } catch { /* already gone */ }
  process.exit(1);
}, Number(process.env.SMOKE_TIMEOUT_MS || 15 * 60_000));
watchdog.unref();
/** Close the app, killing it if it does not quit in time. */
async function close(app) {
  await within(app.close(), 30_000, 'closing the app').catch((e) => {
    console.log(`  ${e.message}: killing it`);
    const proc = app.process();
    try { proc.kill(); } catch { /* already gone */ }
    // Let it actually exit before anything touches its profile folder (Windows keeps open files locked).
    return proc.exitCode === null ? within(new Promise((res) => proc.once('exit', res)), 10_000, 'waiting for it to exit').catch(() => {}) : undefined;
  });
  openApp = null;
}

async function launch() {
  step('launching the app');
  const app = await electron.launch({ executablePath: exe, args, env, timeout: 120_000 });
  openApp = app;
  const page = await within(app.firstWindow(), 120_000, 'the first window');
  page.setDefaultTimeout(300_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.waitForFunction(() => window.helarrow !== undefined);
  return { app, page, errors };
}
const win = (app, fn, arg) => app.evaluate(({ BrowserWindow }, [f, a]) => new Function('w', 'a', `return (${f})(w, a)`)(BrowserWindow.getAllWindows()[0], a), [fn.toString(), arg]);
// A crashed page may never answer: give up after 10 s.
const js = (app, code) => within(app.evaluate(({ BrowserWindow }, c) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(c), code), 10_000, 'page script');

let { app, page, errors } = await launch();
const w0 = await win(app, (w) => ({ title: w.getTitle(), visible: w.isVisible() }));
check('window opens', w0.title === 'HELARROW' && w0.visible, JSON.stringify(w0));
const bridge = await page.evaluate(async () => ({ platform: window.helarrowNative?.platform, info: await window.helarrowNative?.info?.() }));
check('desktop bridge', bridge.platform === 'desktop' && !!bridge.info, `${bridge.info?.os} · Electron ${bridge.info?.electron}`);
const upd = await page.evaluate(async () => {
  for (let i = 0; i < 40; i++) {
    const s = await window.helarrowNative?.updates?.status();
    if (s) return s;
    await new Promise((r) => setTimeout(r, 250));
  }
  return null;
});
check('auto-updater bridge (off when not installed)', upd?.state === 'off' && upd.reason === 'dev', JSON.stringify(upd));

step('starting a game and saving');
const play = await page.evaluate(async () => {
  const g = window.helarrow;
  localStorage.setItem('helarrow.tutorialDone.v1', '1');
  g.intro?.abort();
  g.intro = null;
  g.story.load({ v: 6, chapter: 99, step: 0, done: [], id: 'done' });
  g.startGame('campaign', 1, false, 0);
  g.cutscene?.abort?.();
  const t0 = performance.now();
  while (g.state !== 'playing' && performance.now() - t0 < 240_000) await new Promise((r) => setTimeout(r, 250));
  await new Promise((r) => setTimeout(r, 3000));
  g.saveNow();
  return { state: g.state, saved: !!localStorage.getItem('helarrow.save.v1.slot0') };
});
check('plays and saves', play.state === 'playing' && play.saved, JSON.stringify(play));

const altEnter = () => win(app, (w) => {
  w.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Enter', modifiers: ['alt'] });
  w.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Enter', modifiers: ['alt'] });
});
step('Alt+Enter');
await altEnter();
await page.waitForTimeout(1200);
const fsOn = await win(app, (w) => w.isFullScreen());
await altEnter();
await page.waitForTimeout(1200);
check('Alt+Enter toggles fullscreen', fsOn && !(await win(app, (w) => w.isFullScreen())));

step('a second copy');
const t0 = Date.now();
const second = spawnSync(exe, args, { env, timeout: 150_000 });
const secondInfo = `status ${second.status}${second.signal ? `, ${second.signal}` : ''}${second.error ? `, ${second.error.message}` : ''}, ${((Date.now() - t0) / 1000).toFixed(1)} s`;
check('a second copy hands over and exits', second.status === 0 && !(await win(app, (w) => w.isDestroyed())), secondInfo);

step('crashing the page');
await win(app, (w) => w.webContents.forcefullyCrashRenderer());
let ready = false;
for (let i = 0; i < 240 && !ready; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  ready = await js(app, 'window.helarrow !== undefined').catch(() => false);
}
// The reloaded page may still be settling (a read during a navigation never answers): ask again for up to a minute.
let after = { error: 'no answer' };
for (let i = 0; i < 30 && !(after.choice === 'offer-safe' && after.offer); i++) {
  await new Promise((r) => setTimeout(r, i ? 2000 : 1500));
  after = await js(app, '({ choice: window.helarrow.guard.choice, offer: !!document.querySelector(".recovery") })').catch((e) => ({ error: e.message }));
}
const offered = ready && after.choice === 'offer-safe' && after.offer;
check('crashed page reloads and offers Safe Mode', offered, JSON.stringify(after));
if (!offered) {
  // Show what the shell saw (a crash loop, a failed reload) rather than just the timeout.
  try { console.log(fs.readFileSync(path.join(userData, 'logs', 'main.log'), 'utf8').split('\n').slice(-25).join('\n')); } catch { /* no log yet */ }
}
await js(app, 'document.querySelectorAll(".recovery button")[1]?.click()').catch(() => {});
await close(app);

const launchFile = path.join(userData, 'launch.json');
const state = JSON.parse(fs.readFileSync(launchFile, 'utf8'));
check('log file and launch state written', fs.existsSync(path.join(userData, 'logs', 'main.log')) && state.port > 0 && !!state.window, `port ${state.port}`);

({ app, page, errors } = await launch());
const re = await page.evaluate(() => ({ slot0: !!localStorage.getItem('helarrow.save.v1.slot0'), choice: window.helarrow.guard.choice }));
check('saves kept after a restart, clean start', re.slot0 && re.choice === 'normal', JSON.stringify(re));
const errors1 = errors;
await close(app);

state.port += 7;
fs.writeFileSync(launchFile, JSON.stringify(state));
({ app, page, errors } = await launch());
const moved = await page.evaluate(() => ({ port: location.port, slot0: !!localStorage.getItem('helarrow.save.v1.slot0') }));
check('saves restored when the port changes', moved.slot0 && Number(moved.port) === state.port, JSON.stringify(moved));
await close(app);

const all = [...errors1, ...errors];
check('no page errors', all.length === 0, all.slice(0, 3).join(' | '));
// Tidying the temp profile is not a check: Electron's helper processes can hold its files a moment longer on Windows.
try {
  fs.rmSync(userData, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 });
} catch (e) {
  console.log(`  (left the temp profile behind: ${e.code ?? e.message})`);
}
console.log(failed ? `${failed} check(s) failed` : 'All desktop checks passed');
process.exit(failed ? 1 : 0);
