// Release QA: frame pacing. The game steps with the frame's real delta time (capped at 50 ms), so the same play must
// come out the same on a 60, 120 or 144 Hz monitor, and on a slow machine running at 30. Each scene below is played at
// every rate, through the game's own input, and compared with 60 Hz:
//  - running forward for 2 s (distance),
//  - a standing jump (peak height and time in the air),
//  - a full draw and a loosed arrow (time to full draw, and where the arrow comes down),
//  - sprinting for 3 s (stamina spent),
//  - a Yaksha chasing the hero for 3 s (ground it closes).
// A rate passes when every measure is within PACING_TOLERANCE (4 % by default) of 60 Hz; times can only be read to the
// nearest frame, so they get one frame of the slower rate on top.
// Then, with the CPU throttled 4× (Chrome DevTools' throttling, as on a low-end laptop), it runs in real time for 20 s
// and checks the loop keeps going with no errors.
//
//   npm run test:release:pacing          (REPORT=dir writes pacing.json)
import { createServer } from 'vite';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const tol = Number(process.env.PACING_TOLERANCE || 0.04);
const server = await createServer({ server: { port: Number(process.env.PORT || 5199), strictPort: true }, logLevel: 'error' });
await server.listen();
const port = server.config.server.port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const report = {};
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failed++;
};
try {
  const pg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  pg.setDefaultTimeout(600000);
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false, pet: 'none' })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await pg.goto(`http://localhost:${port}/?syncload&nointro`);
  await pg.waitForFunction(() => window.helarrow !== undefined);
  const rates = [30, 60, 120, 144];
  const results = await pg.evaluate((rates) => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const out = {};
    for (const hz of rates) {
      const dt = 1 / hz;
      const step = (seconds) => { const n = Math.round(seconds * hz); for (let i = 0; i < n; i++) { g.update(dt); g.input.endFrame(); } };
      const fresh = () => {
        g.startGame('campaign', 0);
        for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(0.5); }
        g.sinceStart = 999;
        for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
        g.player.spawn(-250, 175, 0);
        g.cam.yaw = 0;
        g.cam.pitch = -0.08;
        step(1);
      };
      const p = g.player, r = {};
      // Running.
      fresh();
      let a = p.pos.clone();
      g.input.press('KeyW'); step(2); g.input.release('KeyW'); step(0.6);
      r.run = Math.hypot(p.pos.x - a.x, p.pos.z - a.z);
      // A standing jump.
      fresh();
      const y0 = p.pos.y;
      let peak = 0, air = 0, up = false;
      g.input.press('Space');
      for (let i = 0; i < Math.round(2 * hz); i++) {
        g.update(dt); g.input.endFrame();
        if (i === 1) g.input.release('Space');
        peak = Math.max(peak, p.pos.y - y0);
        if (!p.grounded) { air += dt; up = true; } else if (up) break;
      }
      r.jumpPeak = peak;
      r.jumpAir = air;
      // Drawing to full, then loosing an arrow at a point 30 m ahead and 2 m up.
      fresh();
      const aim = p.pos.clone().add(new p.pos.constructor(0, 2, 30));
      p.aimPoint = () => aim.clone();
      g.input.press('Mouse0');
      let tDraw = 0;
      for (let i = 0; i < Math.round(3 * hz); i++) { g.update(dt); g.input.endFrame(); if (p.drawAmount < 1) tDraw += dt; }
      r.drawTime = tDraw;
      const before = g.arrows.arrows.length;
      g.input.release('Mouse0');
      g.update(dt); g.input.endFrame();
      const arrow = g.arrows.arrows[before] ?? g.arrows.arrows[g.arrows.arrows.length - 1];
      let flight = 0;
      const start = arrow ? arrow.pos.clone() : null;
      while (arrow && arrow.vel.lengthSq() > 1 && flight < 3) { g.update(dt); g.input.endFrame(); flight += dt; }
      r.arrowRange = arrow && start ? Math.hypot(arrow.pos.x - start.x, arrow.pos.z - start.z) : -1;
      r.arrowFlight = flight;
      // Sprinting.
      fresh();
      const s0 = p.stamina;
      g.input.press('KeyW'); g.input.press('ShiftLeft'); step(3); g.input.release('ShiftLeft'); g.input.release('KeyW');
      r.sprintStamina = s0 - p.stamina;
      // A Yaksha chasing.
      fresh();
      const e = g.enemies.spawn(0, p.pos.x, p.pos.z + 22, -1, -1);
      g.enemies.alarm(e);
      const d0 = Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      for (let i = 0; i < Math.round(3 * hz); i++) { p.iFrames = 99; g.update(dt); g.input.endFrame(); }
      r.chaseClosed = d0 - Math.hypot(e.pos.x - p.pos.x, e.pos.z - p.pos.z);
      g.enemies.despawn(e.id);
      for (const k of Object.keys(r)) r[k] = Math.round(r[k] * 1000) / 1000;
      out[hz] = r;
    }
    return out;
  }, rates);
  report.rates = results;
  const base = results[60];
  for (const hz of rates.filter((x) => x !== 60)) {
    // Times (in the air, in flight, to full draw) can only be read to the nearest frame: one frame of the slower rate is allowed.
    const slack = (k) => (/Air|Flight|Time/.test(k) ? 1 / Math.min(hz, 60) : 0);
    const off = Object.entries(results[hz]).map(([k, v]) => [k, Math.max(0, Math.abs(v - base[k]) - slack(k)) / Math.max(1e-6, Math.abs(base[k]))]);
    const worst = off.reduce((a, b) => (b[1] > a[1] ? b : a));
    check(`${hz} Hz plays like 60 Hz`, off.every(([, d]) => d <= tol), `worst ${worst[0]} ${(worst[1] * 100).toFixed(1)} % · ${JSON.stringify(results[hz])}`);
  }
  console.log(`  60 Hz: ${JSON.stringify(base)}`);

  // Real time with the CPU throttled 4×: the loop must keep running, with no errors.
  const cdp = await pg.context().newCDPSession(pg);
  await pg.evaluate(() => {
    const g = window.helarrow;
    g.startGame('campaign', 0);
    for (let k = 0; k < 6; k++) g.cutscene.abort();
    g.renderer.setAnimationLoop(() => g.frame());
    window.__frames = 0;
    window.__t0 = performance.now();
    window.__game0 = g.time;
    const count = () => { window.__frames++; requestAnimationFrame(count); };
    requestAnimationFrame(count);
  });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await pg.waitForTimeout(20000);
  const live = await pg.evaluate(() => ({ frames: window.__frames, seconds: (performance.now() - window.__t0) / 1000, gameSeconds: window.helarrow.time - window.__game0, state: window.helarrow.state, halted: window.helarrow.guard.halted }));
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  report.throttled = live;
  check('runs in real time with the CPU throttled 4×', live.frames > 0 && live.gameSeconds > 0 && !live.halted && !errors.length,
    `${live.frames} frames in ${live.seconds.toFixed(1)} s, ${live.gameSeconds.toFixed(1)} s of game time (time slows below 20 FPS by design: each frame counts at most 50 ms) ${errors.slice(0, 2).join(' | ')}`);
} finally {
  await browser.close();
  await server.close();
}
if (process.env.REPORT) fs.writeFileSync(path.join(process.env.REPORT, 'pacing.json'), JSON.stringify(report, null, 2));
console.log(failed ? `${failed} pacing check(s) failed` : 'All pacing checks passed');
process.exit(failed ? 1 : 0);
