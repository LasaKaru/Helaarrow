// Desktop smoke test (H5): drives the real Electron app on Windows, macOS or Linux.
//
//   npm run desktop:prepare && (cd desktop && npm install)
//   npm run test:desktop                      # Windows / macOS
//   xvfb-run -a npm run test:desktop          # Linux without a display
//
// ELECTRON_PATH=<electron binary> overrides the one in desktop/node_modules.
// Checks: the window and bridge, a game started and saved, Alt+Enter, a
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
const env = { ...process.env, HELARROW_USER_DATA: userData, HELARROW_NO_STEAM: '1' };
// Software GL keeps it running on CI machines without a GPU; root on Linux needs --no-sandbox.
const args = [...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', appDir];

let failed = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
};

async function launch() {
  const app = await electron.launch({ executablePath: exe, args, env, timeout: 120_000 });
  const page = await app.firstWindow();
  page.setDefaultTimeout(300_000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.waitForFunction(() => window.helarrow !== undefined);
  return { app, page, errors };
}
const win = (app, fn, arg) => app.evaluate(({ BrowserWindow }, [f, a]) => new Function('w', 'a', `return (${f})(w, a)`)(BrowserWindow.getAllWindows()[0], a), [fn.toString(), arg]);
const js = (app, code) => app.evaluate(({ BrowserWindow }, c) => BrowserWindow.getAllWindows()[0].webContents.executeJavaScript(c), code);

let { app, page, errors } = await launch();
const w0 = await win(app, (w) => ({ title: w.getTitle(), visible: w.isVisible() }));
check('window opens', w0.title === 'HELARROW' && w0.visible, JSON.stringify(w0));
const bridge = await page.evaluate(async () => ({ platform: window.helarrowNative?.platform, info: await window.helarrowNative?.info?.() }));
check('desktop bridge', bridge.platform === 'desktop' && !!bridge.info, `${bridge.info?.os} · Electron ${bridge.info?.electron}`);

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
await altEnter();
await page.waitForTimeout(1200);
const fsOn = await win(app, (w) => w.isFullScreen());
await altEnter();
await page.waitForTimeout(1200);
check('Alt+Enter toggles fullscreen', fsOn && !(await win(app, (w) => w.isFullScreen())));

const second = spawnSync(exe, args, { env, timeout: 60_000 });
check('a second copy hands over and exits', second.status === 0 && !(await win(app, (w) => w.isDestroyed())));

await win(app, (w) => w.webContents.forcefullyCrashRenderer());
let ready = false;
for (let i = 0; i < 240 && !ready; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  ready = await js(app, 'window.helarrow !== undefined').catch(() => false);
}
await new Promise((r) => setTimeout(r, 1500));
const after = await js(app, '({ choice: window.helarrow.guard.choice, offer: !!document.querySelector(".recovery") })');
check('crashed page reloads and offers Safe Mode', ready && after.choice === 'offer-safe' && after.offer, JSON.stringify(after));
await js(app, 'document.querySelectorAll(".recovery button")[1]?.click()');
await app.close();

const launchFile = path.join(userData, 'launch.json');
const state = JSON.parse(fs.readFileSync(launchFile, 'utf8'));
check('log file and launch state written', fs.existsSync(path.join(userData, 'logs', 'main.log')) && state.port > 0 && !!state.window, `port ${state.port}`);

({ app, page, errors } = await launch());
const re = await page.evaluate(() => ({ slot0: !!localStorage.getItem('helarrow.save.v1.slot0'), choice: window.helarrow.guard.choice }));
check('saves kept after a restart, clean start', re.slot0 && re.choice === 'normal', JSON.stringify(re));
const errors1 = errors;
await app.close();

state.port += 7;
fs.writeFileSync(launchFile, JSON.stringify(state));
({ app, page, errors } = await launch());
const moved = await page.evaluate(() => ({ port: location.port, slot0: !!localStorage.getItem('helarrow.save.v1.slot0') }));
check('saves restored when the port changes', moved.slot0 && Number(moved.port) === state.port, JSON.stringify(moved));
await app.close();

const all = [...errors1, ...errors];
check('no page errors', all.length === 0, all.slice(0, 3).join(' | '));
fs.rmSync(userData, { recursive: true, force: true });
console.log(failed ? `${failed} check(s) failed` : 'All desktop checks passed');
process.exit(failed ? 1 : 0);
