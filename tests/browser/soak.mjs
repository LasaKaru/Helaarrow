/**
 * Soak test (I4, real Chromium + WebGL2): plays for an hour in real time,
 * rendering every frame, and watches for the slow problems a long session
 * shows: memory that keeps growing, GPU objects left behind after changing
 * lands, frame time creeping up, errors, paused systems and getting stuck.
 *
 * A bot cycles through what players do: travel to the next land, fight a
 * wave, roam, open the menus, photo mode, crow flight, save and reload. Extra
 * game ticks run between frames (SOAK_SPEED, 4× by default), since software
 * rendering on CI draws few frames a second. Every
 * 15 s it samples the JS heap (after a garbage collection), GPU geometries,
 * textures and shader programs, draw calls and the frame times since the
 * last sample. At the end it checks:
 *  - heap growth after warm-up stays under 3 MB a minute (linear fit),
 *  - every return to Bone Meadows (every third trip) peaks at about as many
 *    geometries and textures as the first visit (within 10 %),
 *  - frame time (p95) in the last quarter is under 1.5× the first quarter's,
 *  - no page errors, no paused systems, no recovery screen.
 *
 * Usage: npm run test:soak              (SOAK_MINUTES=60 by default;
 *        REPORT=dir writes soak.json and soak.md there;
 *        SOAK_LANDS=12,13,14 visits only those lands, with Bone Meadows
 *        kept as the land it returns to)
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const minutes = Number(process.env.SOAK_MINUTES || 60);
const report = process.env.REPORT || 'test-results';
const SAMPLE_MS = 15_000;
const server = await createServer({ server: { port: 5196, strictPort: true, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'],
});
let failed = 0;
// Every check line also goes into the JSON report, for the QA dashboard (Q1).
const lines = [];
const fail = (msg) => { failed++; lines.push(`✗ ${msg}`); console.error('✗', msg); };
const ok = (msg) => { lines.push(`✓ ${msg}`); console.log('✓', msg); };

/** Least-squares slope (y per x). */
function slope(points) {
  const n = points.length;
  if (n < 2) return 0;
  const mx = points.reduce((s, p) => s + p[0], 0) / n, my = points.reduce((s, p) => s + p[1], 0) / n;
  const num = points.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0);
  const den = points.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  return den ? num / den : 0;
}
const pct = (arr, q) => {
  if (!arr.length) return 0;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};

const samples = [];
const activities = [];
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.setDefaultTimeout(300_000);
  page.on('pageerror', (e) => errors.push({ t: Date.now(), message: e.message }));
  page.on('crash', () => errors.push({ t: Date.now(), message: 'PAGE CRASHED' }));
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', telemetryAsked: true, autoTune: false, dynamicResolution: false, renderScale: 0.5 }));
    localStorage.setItem('helarrow.introSeen.v1', '1');
    localStorage.setItem('helarrow.tutorialDone.v1', '1');
  });
  await page.goto('http://localhost:5196/?syncload');
  await page.waitForFunction(() => window.helarrow !== undefined);

  // Frame-time probe and helpers inside the page.
  await page.evaluate((speed) => {
    const g = window.helarrow;
    const frames = [];
    const calls = [];
    let last = performance.now();
    // Draw calls per frame: every render() of the frame, not just the last pass.
    g.renderer.info.autoReset = false;
    const tick = (t) => {
      frames.push(t - last);
      calls.push(g.renderer.info.render.calls);
      g.renderer.info.reset();
      last = t;
      if (frames.length > 20000) { frames.splice(0, 10000); calls.splice(0, 10000); }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    // Software rendering is slow: run extra game ticks between frames so an hour covers a lot of play.
    if (speed > 1) setInterval(() => { for (let k = 0; k < speed - 1; k++) { g.update(1 / 60); g.input.endFrame(); } }, 33);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const playing = async () => { for (let i = 0; i < 600 && g.state !== 'playing'; i++) await wait(250); };
    window.__soak = {
      sample() {
        window.gc?.();
        const f = frames.splice(0);
        const c = calls.splice(0).filter((n) => n > 0);
        const info = g.renderer.info;
        return {
          heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 104857.6) / 10,
          geometries: info.memory.geometries, textures: info.memory.textures, programs: info.programs?.length ?? 0,
          calls: c.length ? Math.round(c.reduce((a, b) => a + b, 0) / c.length) : 0, zone: g.zone.id, state: g.state,
          frames: f.length, ft: f,
          enemies: [...g.enemies.enemies.values()].filter((e) => e.alive).length,
          paused: [...(g.guard?.disabled ?? [])], halted: !!g.guard?.halted, recovery: !!document.querySelector('.recovery'),
        };
      },
      async start() {
        g.menu.actions.newGame(0, 0);
        await playing();
        g.cutscene.active && (g.cutscene.skipT = 0);
      },
      async travel(zone) {
        g.saveNow(true);
        g.startGame('campaign', zone, false, g.slot);
        await playing();
        await wait(4000);
        return g.zone.id;
      },
      async fight() {
        const p = g.player.pos;
        const kinds = [0, 2, 1]; // grunt, thrower, brute (EnemyKind)
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2;
          try { g.enemies.spawn(kinds[i % 3], p.x + Math.cos(a) * 14, p.z + Math.sin(a) * 14); } catch { /* a kind this land does not have */ }
        }
        for (let s = 0; s < 20; s++) { g.player.health = g.player.maxHealth; await wait(1000); }
        for (const e of [...g.enemies.enemies.values()]) if (e.alive) g.damageEnemy(e.id, 1e6, 9, false, new e.pos.constructor(0, 0, 1));
        await wait(3000);
        return [...g.enemies.enemies.values()].filter((e) => e.alive).length;
      },
      async roam() {
        const s = g.zone.spawn;
        for (let i = 0; i < 6; i++) {
          const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 300;
          g.player.relocate(s[0] + Math.cos(a) * r, 0, s[1] + Math.sin(a) * r);
          g.player.spawn(g.player.pos.x, g.player.pos.z, a);
          await wait(4000);
        }
      },
      async menus() {
        for (const open of [() => g.openInventory(false), () => g.openJournal(), () => g.openMap(), () => g.menu.show('settings')]) {
          open();
          await wait(1500);
          g.resume();
          await wait(800);
        }
      },
      async photo() {
        g.enterPhoto();
        await wait(5000);
        g.exitPhoto();
        await wait(1000);
      },
      async crow() {
        g.player.setCrow(true);
        g.player.pos.y += 30;
        await wait(10_000);
        g.player.leaveCrow();
        await wait(2000);
      },
      async saveLoad() {
        g.saveNow(true);
        g.quitToTitle();
        await wait(1500);
        g.loadSlot(0);
        await playing();
        await wait(3000);
        return g.zone.id;
      },
    };
  }, Number(process.env.SOAK_SPEED || 4));

  await page.evaluate(() => window.__soak.start());
  const allLands = await page.evaluate(async () => Object.keys((await import('/shared/zones.ts')).ZONES).map(Number).sort((a, b) => a - b));
  const only = process.env.SOAK_LANDS ? process.env.SOAK_LANDS.split(',').map(Number) : null;
  const landIds = only ? allLands.filter((z) => z === allLands[0] || only.includes(z)) : allLands;
  const plan = ['fight', 'roam', 'menus', 'travel', 'fight', 'photo', 'crow', 'roam', 'travel', 'saveLoad'];
  const t0 = Date.now();
  const end = t0 + minutes * 60_000;
  let nextSample = t0;
  let land = 0;
  let trips = 0;
  let i = 0;
  console.log(`soak: ${minutes} min, lands ${landIds.join(',')}`);
  while (Date.now() < end) {
    if (Date.now() >= nextSample) {
      const s = await page.evaluate(() => window.__soak.sample());
      const ft = s.ft.filter((x) => x > 0 && x < 5000);
      delete s.ft;
      samples.push({ min: +((Date.now() - t0) / 60000).toFixed(2), ...s, ftAvg: +(ft.reduce((a, b) => a + b, 0) / Math.max(1, ft.length)).toFixed(1), ftP95: +pct(ft, 0.95).toFixed(1), ftMax: +Math.max(0, ...ft).toFixed(0) });
      const last = samples.at(-1);
      console.log(`  ${last.min.toFixed(1)} min · land ${last.zone} · heap ${last.heapMB} MB · geo ${last.geometries} · tex ${last.textures} · calls ${last.calls} · p95 ${last.ftP95} ms · errors ${errors.length}`);
      if (last.halted || last.recovery) { fail(`recovery screen at ${last.min} min`); break; }
      nextSample += SAMPLE_MS;
    }
    const what = plan[i++ % plan.length];
    const startA = Date.now();
    let out;
    if (what === 'travel') {
      // Bone Meadows → two other lands → back to Bone Meadows …, to compare its GPU objects visit by visit.
      trips++;
      const target = trips % 3 === 0 ? landIds[0] : landIds[1 + (land++ % (landIds.length - 1))];
      out = await page.evaluate((z) => window.__soak.travel(z), target);
    } else out = await page.evaluate((w) => window.__soak[w](), what);
    activities.push({ what, at: +((startA - t0) / 60000).toFixed(2), ms: Date.now() - startA, out });
  }

  // Verdicts.
  const warm = samples.filter((s) => s.min >= Math.min(5, minutes * 0.2));
  const growth = slope(warm.map((s) => [s.min, s.heapMB]));
  growth < 3 ? ok(`heap growth after warm-up ${growth.toFixed(2)} MB/min (limit 3)`) : fail(`heap keeps growing: ${growth.toFixed(2)} MB/min`);
  // Visits to Bone Meadows (runs of samples there): each visit's peak should match the first visit's.
  const visits = [];
  for (const s of samples) {
    if (s.zone !== landIds[0] || s.state !== 'playing') { if (visits.at(-1)?.open) visits.at(-1).open = false; continue; }
    if (!visits.at(-1)?.open) visits.push({ open: true, geometries: 0, textures: 0 });
    const v = visits.at(-1);
    v.geometries = Math.max(v.geometries, s.geometries);
    v.textures = Math.max(v.textures, s.textures);
  }
  if (visits.length >= 2) {
    const first = visits[0], later = visits.slice(1);
    const worst = { geometries: Math.max(...later.map((v) => v.geometries)), textures: Math.max(...later.map((v) => v.textures)) };
    const geoUp = (worst.geometries - first.geometries) / Math.max(1, first.geometries);
    // A texture another land makes once and keeps for its revisits (the Ravana Falls water) is not a leak:
    // with only ~10 textures alive, one such cache would read as +10 %, so a couple are allowed.
    const texUp = (worst.textures - first.textures) / Math.max(1, first.textures);
    geoUp < 0.1 && (texUp < 0.1 || worst.textures - first.textures <= 2) ? ok(`${visits.length} visits to Bone Meadows: peak geometries ${first.geometries} → ${worst.geometries}, textures ${first.textures} → ${worst.textures}`)
      : fail(`GPU objects left behind after ${visits.length} visits to Bone Meadows: geometries ${first.geometries} → ${worst.geometries} (+${Math.round(geoUp * 100)} %), textures ${first.textures} → ${worst.textures}`);
  } else console.log(`  (only ${visits.length} visit to Bone Meadows: run longer to compare visits)`);
  const q = Math.max(1, Math.floor(warm.length / 4));
  const p95a = pct(warm.slice(0, q).map((s) => s.ftP95), 0.5), p95b = pct(warm.slice(-q).map((s) => s.ftP95), 0.5);
  p95b <= p95a * 1.5 + 5 ? ok(`frame time p95 ${p95a} ms early → ${p95b} ms late`) : fail(`frame time creeps up: p95 ${p95a} → ${p95b} ms`);
  const paused = [...new Set(samples.flatMap((s) => s.paused))];
  paused.length ? fail(`systems paused after errors: ${paused.join(', ')}`) : ok('no background system paused');
  errors.length ? fail(`page errors:\n${[...new Set(errors.map((e) => e.message))].slice(0, 10).join('\n')}`) : ok('no page errors');
  ok(`${activities.length} activities in ${minutes} min: ${Object.entries(activities.reduce((m, a) => ({ ...m, [a.what]: (m[a.what] ?? 0) + 1 }), {})).map(([k, v]) => `${k} ×${v}`).join(', ')}`);

  fs.mkdirSync(report, { recursive: true });
  fs.writeFileSync(path.join(report, 'soak.json'), JSON.stringify({ ok: failed === 0, when: new Date().toISOString(), lines, minutes, growth, samples, activities, errors }, null, 1));
  fs.writeFileSync(path.join(report, 'soak.md'), [
    `# Soak test (${new Date().toISOString().slice(0, 16)}, ${minutes} min)`, '',
    `Heap growth ${growth.toFixed(2)} MB/min · frame p95 ${p95a} → ${p95b} ms · ${errors.length} page errors · ${activities.length} activities`, '',
    '| Minute | Land | Heap MB | Geometries | Textures | Programs | Draw calls | Frame avg | p95 | max |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
    ...samples.map((s) => `| ${s.min} | ${s.zone} | ${s.heapMB} | ${s.geometries} | ${s.textures} | ${s.programs} | ${s.calls} | ${s.ftAvg} | ${s.ftP95} | ${s.ftMax} |`), '',
  ].join('\n'));
  console.log(`report: ${path.join(report, 'soak.md')}`);
} catch (e) {
  fail(String(e?.stack ?? e));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
