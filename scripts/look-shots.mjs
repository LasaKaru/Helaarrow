// Living World screenshots (R1): the same view in the Ink, Painted and Realistic looks.
//   node scripts/look-shots.mjs [outDir] [zone] [quality]
// Starts the dev server, plays a few seconds in the land, and writes look-<name>-<zone>.png for each look.
import { createServer } from 'vite';
import { chromium } from 'playwright';
import fs from 'node:fs';

const out = process.argv[2] ?? 'test-results/looks';
const zone = Number(process.argv[3] ?? 1);
const quality = process.argv[4] ?? 'high';
fs.mkdirSync(out, { recursive: true });
const server = await createServer({ server: { port: 5299, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(600000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript((q) => {
    localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: q, dayCycle: false, gpuName: 'test', renderScale: 1 }));
    localStorage.setItem('helarrow.introSeen.v1', '1');
  }, quality);
  await page.goto('http://localhost:5299/?syncload');
  await page.waitForFunction(() => window.helarrow !== undefined);
  await page.evaluate((z) => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    g.startGame('campaign', z);
    for (let i = 0; i < 90; i++) { g.update(1 / 60); g.input.endFrame(); }
    // Past the land's arrival flyover.
    if (g.cutscene?.active) g.cutscene.abort();
    for (let i = 0; i < 30; i++) { g.update(1 / 60); g.input.endFrame(); }
    document.querySelectorAll('.hud, .toast, .banner, #hud').forEach((e) => { e.style.display = 'none'; });
  }, zone);
  for (const look of ['ink', 'painted', 'realistic']) {
    await page.evaluate((l) => {
      const g = window.helarrow;
      g.settings.worldLook = l;
      g.applySettings();
      for (let i = 0; i < 4; i++) { g.update(1 / 60); g.input.endFrame(); }
      g.render();
    }, look);
    // Give an HD texture pack (R2) time to load, then draw again.
    await page.waitForTimeout(1500);
    await page.evaluate(() => { const g = window.helarrow; g.update(1 / 60); g.input.endFrame(); g.render(); });
    await page.screenshot({ path: `${out}/look-${look}-${zone}.png` });
    console.log(`✓ ${look}`);
  }
  if (errors.length) console.log('page errors:\n' + errors.slice(0, 8).join('\n'));
} finally {
  await browser.close();
  await server.close();
}
