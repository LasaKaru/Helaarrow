// Release QA: every land, profiled and compared with how it looked before.
//
// For each land, at 1920×1080 on High (default look and style), from a fixed camera with nothing moving:
//  - load time, and the first frame's time (most of it compiling shaders the first time a land's materials appear),
//  - draw calls and triangles for that frame, shader programs, geometries and textures held on the GPU, JS heap,
//  - console errors and page errors while loading and drawing,
//  - a visual fingerprint: the frame shrunk to 64×36 grey levels. Against tests/release/baseline.json a land fails
//    when its mean difference passes VISUAL_TOLERANCE (8 levels of 255 by default): a change big enough to be a
//    missing sky, a black screen or a land drawn wrong, not the drift of crowds and leaves. UPDATE=1 writes the
//    baseline from this run; ONLY=0,4,21 limits the lands.
// Budgets (warnings, not failures): over 2,500 draw calls or 3 million triangles in the frame.
//
//   npm run test:release:profile          (REPORT=dir writes profile.json, profile.md and a picture per land)
import { createServer } from 'vite';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const baselineFile = path.join(here, 'baseline.json');
const tol = Number(process.env.VISUAL_TOLERANCE || 8);
const only = process.env.ONLY ? process.env.ONLY.split(',').map(Number) : null;
const out = process.env.REPORT || null;
const server = await createServer({ server: { port: Number(process.env.PORT || 5199), strictPort: true }, logLevel: 'error' });
await server.listen();
const port = server.config.server.port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info', '--js-flags=--expose-gc'] });
const baseline = fs.existsSync(baselineFile) && !process.env.UPDATE ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : null;
const fresh = {};
const rows = [];
let failed = 0;
try {
  const pg = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  pg.setDefaultTimeout(600000);
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errors.push(`console: ${m.text()}`); });
  await pg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'high', dayCycle: false, weather: false, season: 'summer', pet: 'none' })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await pg.goto(`http://localhost:${port}/?syncload&nointro`);
  await pg.waitForFunction(() => window.helarrow !== undefined);
  // Every land (ZoneId in shared/terrain.ts runs 0..24).
  const zones = Number(process.env.ZONES || 25);
  for (let z = 0; z < zones; z++) {
    if (only && !only.includes(z)) continue;
    const before = errors.length;
    const r = await pg.evaluate(async (z) => {
      const g = window.helarrow;
      g.renderer.setAnimationLoop(null);
      const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
      const t0 = performance.now();
      g.startGame('campaign', z);
      for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(20); }
      const load = performance.now() - t0;
      for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
      g.sinceStart = 999;
      step(10);
      // A fixed camera: over the hero's start, looking across the land.
      const def = g.zone, sp = def.spawn, c = g.cam.camera, y = g.world.heightAt(sp[0], sp[1]);
      c.position.set(sp[0] - 18, y + 14, sp[1] - 18);
      c.lookAt(sp[0] + 40, y + 2, sp[1] + 40);
      c.updateMatrixWorld();
      // Count the whole frame (every pass: shadows, scene, post), not just the last pass drawn.
      const info = g.renderer.info;
      info.autoReset = false;
      info.reset();
      const t1 = performance.now();
      g.render();
      g.renderer.getContext().finish?.();
      const firstFrame = performance.now() - t1;
      info.reset();
      const t2 = performance.now();
      g.render();
      const secondFrame = performance.now() - t2;
      const frame = { calls: info.render.calls, triangles: info.render.triangles };
      info.autoReset = true;
      window.gc?.();
      const heap = performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null;
      // The fingerprint: the canvas at 64×36 in grey levels.
      const src = g.renderer.domElement, cv = document.createElement('canvas');
      cv.width = 64; cv.height = 36;
      const cx = cv.getContext('2d');
      g.render();
      cx.drawImage(src, 0, 0, 64, 36);
      const px = cx.getImageData(0, 0, 64, 36).data, grey = [];
      for (let i = 0; i < px.length; i += 4) grey.push(Math.round(px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114));
      return {
        zone: z, name: def.name, load: Math.round(load), firstFrame: Math.round(firstFrame), secondFrame: Math.round(secondFrame),
        calls: frame.calls, triangles: frame.triangles, geometries: info.memory.geometries, textures: info.memory.textures,
        programs: info.programs ? info.programs.length : null, heap: heap && Math.round(heap), grey,
      };
    }, z);
    r.errors = errors.slice(before);
    fresh[z] = r.grey;
    let diff = null;
    if (baseline?.[z]) diff = r.grey.reduce((a, v, i) => a + Math.abs(v - baseline[z][i]), 0) / r.grey.length;
    r.visual = diff === null ? 'new' : +diff.toFixed(1);
    const bad = r.errors.length > 0 || (diff !== null && diff > tol);
    if (bad) failed++;
    const warn = r.calls > 2500 || r.triangles > 3e6 ? ' ⚠ over budget' : '';
    console.log(`${bad ? '✗' : '✓'} ${z} ${r.name}: load ${(r.load / 1000).toFixed(1)} s · first frame ${(r.firstFrame / 1000).toFixed(1)} s · ${r.calls} calls · ${(r.triangles / 1e6).toFixed(2)} M tris · ${r.programs} programs · ${r.geometries} geo · ${r.textures} tex · heap ${r.heap} MB · look ${r.visual}${warn}${r.errors.length ? ` · ${r.errors.slice(0, 2).join(' | ')}` : ''}`);
    if (out) await pg.screenshot({ path: path.join(out, `land-${String(z).padStart(2, '0')}.jpg`), quality: 70, type: 'jpeg' });
    delete r.grey;
    rows.push(r);
  }
} finally {
  await browser.close();
  await server.close();
}
if (process.env.UPDATE || !baseline) {
  const merged = { ...(fs.existsSync(baselineFile) ? JSON.parse(fs.readFileSync(baselineFile, 'utf8')) : {}), ...fresh };
  fs.writeFileSync(baselineFile, JSON.stringify(merged));
  console.log(`baseline written for ${Object.keys(fresh).length} land(s)`);
}
if (out) {
  fs.writeFileSync(path.join(out, 'profile.json'), JSON.stringify(rows, null, 2));
  const md = ['| # | Land | Load (s) | First frame (s) | Draw calls | Triangles | Programs | Geometries | Textures | Heap (MB) | Look Δ |', '|---|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map((r) => `| ${r.zone} | ${r.name} | ${(r.load / 1000).toFixed(1)} | ${(r.firstFrame / 1000).toFixed(1)} | ${r.calls} | ${(r.triangles / 1e6).toFixed(2)} M | ${r.programs} | ${r.geometries} | ${r.textures} | ${r.heap} | ${r.visual} |`)];
  fs.writeFileSync(path.join(out, 'profile.md'), md.join('\n') + '\n');
}
console.log(failed ? `${failed} land(s) failed` : 'All lands passed');
process.exit(failed ? 1 : 0);
