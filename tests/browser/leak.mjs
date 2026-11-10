/**
 * Memory-leak run (Q2, real Chromium + WebGL2). Where the soak test plays
 * for an hour and watches the trend, this repeats one fixed cycle of
 * everything a player does, several times over, and compares the cycles:
 * after a warm-up, the same cycle must leave the game the same size.
 *
 * One cycle: travel to another land and back to Bone Meadows (arrival scenes
 * skipped), a 40-Yaksha fight to the last body, a volley of arrows, every
 * menu opened and closed, photo mode, crow flight, and save → quit to the
 * title → load. After each cycle (back in Bone Meadows, after a garbage
 * collection) it records:
 *  - JS heap,
 *  - GPU geometries, textures and shader programs,
 *  - objects in the scene,
 *  - elements on the page.
 * It fails when, after the warm-up cycles, the heap grows more than
 * LEAK_MB_PER_CYCLE (1.5 MB by default, a least-squares fit) per cycle, or
 * geometries, textures, scene objects or page elements end more than 5%
 * (and a few items) above the first measured cycle, or any page error.
 *
 * Usage: npm run test:leak       (LEAK_CYCLES=8, LEAK_WARMUP=2, REPORT=dir writes leak.json and leak.md)
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const cycles = Number(process.env.LEAK_CYCLES || 8);
const warmup = Number(process.env.LEAK_WARMUP || 2);
const limitMB = Number(process.env.LEAK_MB_PER_CYCLE || 1.5);
const report = process.env.REPORT || 'test-results';
const server = await createServer({ server: { port: 5194, strictPort: true, hmr: false }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'],
});
let failed = 0;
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

const rows = [];
const errors = [];
const t0 = Date.now();
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.setDefaultTimeout(0);
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('crash', () => errors.push('PAGE CRASHED'));
  page.on('console', (m) => { if (m.text().startsWith('[leak] ')) console.log(`    ${m.text().slice(7)} (${Math.round((Date.now() - t0) / 1000)} s)`); });
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false, telemetryAsked: true, autoTune: false, dynamicResolution: false, renderScale: 0.5 }));
    localStorage.setItem('helarrow.introSeen.v1', '1');
    localStorage.setItem('helarrow.tutorialDone.v1', '1');
  });
  await page.goto('http://localhost:5194/?syncload&nointro');
  await page.waitForFunction(() => window.helarrow !== undefined);

  await page.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    // Step the game without drawing (software rendering takes seconds a frame), and draw once at the end
    // of each activity: GPU objects are created when first drawn, so that is enough to count them.
    const step = (n) => {
      for (let i = 0; i < n; i++) {
        g.update(1 / 60);
        g.input.endFrame();
      }
    };
    const draw = () => g.render();
    const settle = () => { for (let k = 0; k < 6 && g.cutscene.active; k++) { g.cutscene.abort(); step(20); } step(30); };
    const meadows = 0;
    window.__leak = {
      start() {
        g.menu.actions.newGame(0, 0);
        settle();
        g.startGame('campaign', meadows, false, g.slot);
        settle();
      },
      cycle(i) {
        const done = [];
        // Another land and back.
        const lands = [1, 4, 7, 9, 13];
        g.saveNow(true);
        g.startGame('campaign', lands[i % lands.length], false, g.slot);
        settle();
        step(120);
        draw();
        g.startGame('campaign', meadows, false, g.slot);
        settle();
        done.push('travel');
        draw();
        console.log('[leak] ' + ['travel'].join(', '));
        // A big fight, to the last body.
        const p = g.player.pos;
        for (let k = 0; k < 40; k++) {
          const a = (k / 40) * Math.PI * 2;
          try { g.enemies.spawn(k % 3 === 0 ? 2 : 0, p.x + Math.cos(a) * 16, p.z + Math.sin(a) * 16); } catch { /* not in this land */ }
        }
        for (let s = 0; s < 6; s++) { g.player.health = g.player.maxHealth; g.player.iFrames = 99; step(30); }
        draw();
        for (const e of [...g.enemies.enemies.values()]) if (e.alive) g.damageEnemy(e.id, 1e6, 0, false, new p.constructor(0, 0, 1));
        step(240);
        for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
        step(10);
        done.push('fight');
        draw();
        console.log('[leak] ' + ['fight'].join(', '));
        // A volley of arrows into the ground ahead.
        for (let k = 0; k < 60; k++) {
          const o = p.clone().setY(p.y + 1.5);
          const aim = o.clone().add(new p.constructor(Math.sin(k) * 20, -2, 25));
          g.onFire({ origin: o, aimPoint: aim, draw: 1, perfect: false, ink: 0 });
          step(2);
        }
        step(240);
        done.push('arrows');
        draw();
        console.log('[leak] ' + ['arrows'].join(', '));
        // Every menu.
        for (const open of [() => g.openInventory(false), () => g.openJournal(), () => g.openMap(), () => g.menu.show('settings'), () => g.menu.show('skills')]) {
          try { open(); } catch { /* a menu this build lacks */ }
          step(20);
          g.resume();
          step(10);
        }
        done.push('menus');
        draw();
        // The Living World looks (R5): each switch reuses the same shaders, so programs stay flat.
        for (const look of ['painted', 'realistic', 'ink']) {
          g.settings.worldLook = look;
          g.applySettings();
          step(5);
          draw();
        }
        done.push('looks');
        console.log('[leak] ' + ['menus'].join(', '));
        // Photo mode and crow flight.
        g.enterPhoto();
        step(60);
        draw();
        g.exitPhoto();
        step(10);
        g.player.setCrow(true);
        g.player.pos.y += 30;
        step(120);
        draw();
        g.player.leaveCrow();
        step(60);
        done.push('photo', 'crow');
        draw();
        console.log('[leak] ' + ['photo', 'crow'].join(', '));
        // Save, quit to the title and load.
        g.saveNow(true);
        g.quitToTitle();
        step(30);
        g.loadSlot(0);
        settle();
        if (g.zone.id !== meadows) { g.startGame('campaign', meadows, false, g.slot); settle(); }
        done.push('save/load');
        draw();
        console.log('[leak] ' + ['save/load'].join(', '));
        return done;
      },
      sample() {
        window.gc?.();
        window.gc?.();
        const info = g.renderer.info;
        let objects = 0;
        g.scene.traverse(() => { objects++; });
        return {
          heapMB: Math.round((performance.memory?.usedJSHeapSize ?? 0) / 104857.6) / 10,
          geometries: info.memory.geometries,
          textures: info.memory.textures,
          programs: info.programs?.length ?? 0,
          objects,
          dom: document.getElementsByTagName('*').length,
          zone: g.zone.id,
          state: g.state,
          paused: [...(g.guard?.disabled ?? [])],
        };
      },
    };
  });

  await page.evaluate(() => window.__leak.start());
  console.log(`leak run: ${cycles} cycles, ${warmup} warm-up`);
  for (let i = 0; i < cycles; i++) {
    const c0 = Date.now();
    const did = await page.evaluate((n) => window.__leak.cycle(n), i);
    const s = await page.evaluate(() => window.__leak.sample());
    rows.push({ cycle: i + 1, seconds: Math.round((Date.now() - c0) / 1000), did, ...s });
    console.log(`  cycle ${i + 1}: heap ${s.heapMB} MB · geo ${s.geometries} · tex ${s.textures} · programs ${s.programs} · objects ${s.objects} · dom ${s.dom} · land ${s.zone} · ${Math.round((Date.now() - c0) / 1000)} s`);
  }

  // Verdict.
  const after = rows.slice(warmup);
  const base = after[0];
  const last = rows.at(-1);
  const mbPerCycle = slope(after.map((r) => [r.cycle, r.heapMB]));
  if (mbPerCycle <= limitMB) ok(`heap steady: ${mbPerCycle >= 0 ? '+' : ''}${mbPerCycle.toFixed(2)} MB per cycle after warm-up (limit ${limitMB}; ${base.heapMB} → ${last.heapMB} MB)`);
  else fail(`heap grows ${mbPerCycle.toFixed(2)} MB per cycle after warm-up (limit ${limitMB}; ${base.heapMB} → ${last.heapMB} MB)`);
  for (const [key, label, slack] of [['geometries', 'GPU geometries', 8], ['textures', 'GPU textures', 4], ['objects', 'scene objects', 40], ['dom', 'page elements', 40]]) {
    const limit = Math.ceil(base[key] * 1.05) + slack;
    if (last[key] <= limit) ok(`${label} steady: ${base[key]} → ${last[key]}`);
    else fail(`${label} keep growing: ${base[key]} → ${last[key]} (limit ${limit}) — ${after.map((r) => r[key]).join(', ')}`);
  }
  const progs = Math.max(...after.map((r) => r.programs));
  if (progs <= base.programs + 6) ok(`shader programs steady: ${base.programs} → ${last.programs}`);
  else fail(`shader programs keep growing: ${after.map((r) => r.programs).join(', ')}`);
  const paused = [...new Set(rows.flatMap((r) => r.paused))];
  paused.length ? fail(`systems paused after errors: ${paused.join(', ')}`) : ok('no background system paused');
  errors.length ? fail(`page errors:\n${[...new Set(errors)].slice(0, 10).join('\n')}`) : ok('no page errors');
} catch (e) {
  fail(String(e?.stack ?? e));
} finally {
  await browser.close();
  await server.close();
}

const secs = Math.round((Date.now() - t0) / 1000);
fs.mkdirSync(report, { recursive: true });
fs.writeFileSync(path.join(report, 'leak.json'), JSON.stringify({ ok: failed === 0, when: new Date().toISOString(), lines, cycles, warmup, seconds: secs, rows, errors }, null, 1));
fs.writeFileSync(path.join(report, 'leak.md'), [
  `## Memory-leak run — ${failed ? `${failed} problem(s)` : 'steady'}`,
  '',
  ...lines.map((l) => `- ${l}`),
  '',
  '| Cycle | Heap | Geometries | Textures | Programs | Scene objects | Page elements | Time |',
  '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...rows.map((r) => `| ${r.cycle}${r.cycle <= warmup ? ' (warm-up)' : ''} | ${r.heapMB} MB | ${r.geometries} | ${r.textures} | ${r.programs} | ${r.objects} | ${r.dom} | ${r.seconds} s |`),
  '',
  `${cycles} cycles in ${secs} s.`,
].join('\n'));
console.log(failed ? `\n${failed} problem(s)` : '\nall steady');
process.exit(failed ? 1 : 0);
