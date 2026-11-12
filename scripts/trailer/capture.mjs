// Trailer frame capture: drives the game deterministically and writes each shot's frames as JPEGs.
//   SHOTS=<file exporting shots> OUT=<dir> LOOKS=<looks.json> [ONLY=name,name] [PREVIEW=1] [PORT=5199] node capture.mjs
// Run from the repository root (Vite serves the game from there). See scripts/trailer/README.md.
import { createServer } from 'vite';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
const W = Number(process.env.W || 1920), H = Number(process.env.H || 1080);
const shots = (await import(path.resolve(process.env.SHOTS))).default;
/** A shot's functions as source the page can call (method shorthand becomes a function expression). */
const fn = (f) => { const s = typeof f === 'string' ? f : f.toString(); return /^(async\s+)?function\b|^\(|^[A-Za-z_$][\w$]*\s*=>/.test(s) ? s : 'function ' + s; };
const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
const server = await createServer({ server: { port: Number(process.env.PORT || 5199), strictPort: true }, logLevel: 'error' });
await server.listen();
const port = server.config.server.port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const shot of shots) {
    if (only && !only.includes(shot.name)) continue;
    const dir = path.join(process.env.OUT, shot.name);
    fs.mkdirSync(dir, { recursive: true });
    const pg = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    pg.setDefaultTimeout(600000);
    const errs = [];
    pg.on('pageerror', (e) => errs.push(e.message));
    const settings = { quality: shot.quality ?? 'high', dayCycle: false, weather: false, worldLook: shot.look ?? 'realistic', characterStyle: 'chunky', pet: 'none', ...(shot.settings ?? {}) };
    await pg.addInitScript((s) => { localStorage.setItem('helarrow.settings.v1', JSON.stringify(s)); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); }, settings);
    await pg.goto(`http://localhost:${port}/?syncload&nointro`);
    await pg.waitForFunction(() => window.helarrow !== undefined, null, { timeout: 300000 });
    await pg.evaluate(fs.readFileSync(new URL('./lib.js', import.meta.url), 'utf8'));
    const t0 = Date.now();
    await pg.evaluate((d) => { window.SHOT = d; }, { looks: JSON.parse(fs.readFileSync(process.env.LOOKS, 'utf8')), ...(shot.data ?? {}) });
    const info = await pg.evaluate(`(${fn(shot.setup)})()`);
    const t1 = Date.now();
    // PREVIEW: run every frame's simulation but only render a few (first, a third, two thirds, last).
    const keep = process.env.PREVIEW ? new Set([0, Math.floor(shot.frames / 3), Math.floor((shot.frames * 2) / 3), shot.frames - 1]) : null;
    let last = null;
    for (let i = 0; i < shot.frames; i++) {
      const want = !keep || keep.has(i);
      const url = await pg.evaluate(`(() => { const r = (${fn(shot.frame)})(${i}, ${shot.frames}); if (r !== undefined) window.__last = r; (window.__log ??= []).push(r ?? null); return ${want} ? T.grab() : null; })()`);
      if (url) fs.writeFileSync(path.join(dir, String(i).padStart(5, '0') + '.jpg'), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
    }
    last = await pg.evaluate(() => window.__last ?? null);
    fs.writeFileSync(path.join(dir, 'log.json'), JSON.stringify(await pg.evaluate(() => window.__log ?? [])));
    console.log(shot.name, shot.frames, 'frames, setup', ((t1 - t0) / 1000).toFixed(0) + 's, per frame', ((Date.now() - t1) / 1000 / shot.frames).toFixed(2) + 's', JSON.stringify(info ?? null).slice(0, 300), JSON.stringify(last).slice(0, 300), errs.slice(0, 2).join(' | '));
    await pg.close();
  }
} finally {
  await browser.close();
  await server.close();
}
