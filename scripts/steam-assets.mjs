// Renders the Steam release art (F50) from the game itself:
//   desktop/steam/achievements/icons/<API>.jpg and <API>_locked.jpg (256×256)
//   desktop/steam/store/<asset>.jpg (every store and library image, see shared/storeassets.ts)
//   desktop/steam/store/library_logo.png (transparent)
// Run: npm run steam:assets   (needs Playwright's Chromium; takes a few minutes)
import fs from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { ACHIEVEMENTS } from '../shared/achievements.ts';
import { steamApiName } from '../shared/steam.ts';
import { STORE_ASSETS, shotCamera } from '../shared/storeassets.ts';

const root = new URL('..', import.meta.url).pathname;
const iconsDir = `${root}desktop/steam/achievements/icons`;
const storeDir = `${root}desktop/steam/store`;
fs.mkdirSync(iconsDir, { recursive: true });
fs.mkdirSync(storeDir, { recursive: true });
const only = process.argv[2]; // 'icons' | 'store' | undefined (both)

const server = await createServer({ root, server: { port: 5189, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// --- Achievement icons: the in-game emoji on an ink-ringed paper disc --------------------------------
if (only !== 'store') {
  const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
  await page.goto('about:blank');
  const rows = ACHIEVEMENTS.map((a) => ({ api: steamApiName(a.id), icon: a.icon }));
  // Make sure the colour emoji font is ready before drawing.
  await page.evaluate(() => document.fonts.load('120px "Noto Color Emoji"', '🏹'));
  const images = await page.evaluate((rows) => {
    const out = {};
    const draw = (emoji, locked) => {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      const g = c.getContext('2d');
      g.fillStyle = locked ? '#3a3a3a' : '#efede6';
      g.fillRect(0, 0, 256, 256);
      // A dry-brush ring: many thin arcs with a little wobble.
      for (let i = 0; i < 26; i++) {
        g.beginPath();
        g.lineWidth = 3 + (i % 5);
        g.strokeStyle = locked ? 'rgba(120,120,120,0.55)' : i % 3 === 0 ? 'rgba(224,16,47,0.85)' : 'rgba(17,17,17,0.8)';
        const r = 104 + Math.sin(i * 2.3) * 5;
        const a0 = (i * 0.37) % (Math.PI * 2);
        g.arc(128 + Math.sin(i) * 2, 128 + Math.cos(i * 1.7) * 2, r, a0, a0 + Math.PI * (1.2 + (i % 4) * 0.2));
        g.stroke();
      }
      g.font = '120px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (locked) g.filter = 'grayscale(1) brightness(0.55) contrast(0.8)';
      g.fillStyle = '#111';
      g.fillText(emoji, 128, 136);
      g.filter = 'none';
      return c.toDataURL('image/jpeg', 0.92);
    };
    for (const r of rows) {
      out[r.api] = draw(r.icon, false);
      out[`${r.api}_locked`] = draw(r.icon, true);
    }
    return out;
  }, rows);
  for (const [name, url] of Object.entries(images)) fs.writeFileSync(`${iconsDir}/${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  console.log(`${Object.keys(images).length} achievement icons → desktop/steam/achievements/icons/`);
  await page.close();
}

// --- Store and library art, rendered in the game ------------------------------------------------------
if (only !== 'icons') {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.setDefaultTimeout(900000);
  await page.addInitScript(() => {
    localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'high', dayCycle: false, weather: false, season: 'summer', hints: false }));
    localStorage.setItem('helarrow.tutorialDone.v1', '1');
    localStorage.setItem('helarrow.introSeen.v1', '1');
  });
  await page.goto('http://localhost:5189/?syncload&nointro');
  await page.waitForFunction(() => window.helarrow !== undefined);
  await page.evaluate(() => document.fonts.ready);
  const logoHtml = (where, w, h) => {
    const size = Math.round(Math.min(w * 0.16, h * 0.3));
    const pos = where === 'left' ? `left:${Math.round(w * 0.05)}px;top:50%;transform:translateY(-50%);text-align:left;`
      : where === 'bottom' ? `left:0;right:0;bottom:${Math.round(h * 0.06)}px;text-align:center;`
      : 'left:0;right:0;top:50%;transform:translateY(-50%);text-align:center;';
    const tag = h > 200 ? `<div style="font-family:'Permanent Marker',sans-serif;font-size:${Math.round(size * 0.2)}px;color:#111;margin-top:${Math.round(size * 0.02)}px">Draw the line. Loose the arrow.</div>` : '';
    return `<div id="store-logo" style="position:fixed;z-index:99;${pos}pointer-events:none">
      <div style="font-family:Bangers,Impact,sans-serif;font-size:${size}px;line-height:0.9;color:#111;letter-spacing:0.02em;text-shadow:${Math.round(size * 0.04)}px ${Math.round(size * 0.04)}px 0 #e0102f, 0 0 ${Math.round(size * 0.12)}px rgba(239,237,230,0.9)">HELARROW</div>${tag}</div>`;
  };
  for (const a of STORE_ASSETS) {
    await page.setViewportSize({ width: a.w, height: a.h });
    if (a.shot) {
      await page.evaluate(({ shot }) => {
        const g = window.helarrow;
        g.renderer.setAnimationLoop(null);
        if (g.state === 'title' || g.zone.id !== shot.zone) g.startGame('campaign', shot.zone);
        g.cutscene.abort();
        g.menu.show('none');
        g.hud.show(false);
      }, { shot: a.shot });
      await page.evaluate(({ shot, fn }) => {
        const g = window.helarrow;
        const shotCamera = new Function('s', 'height', `return (${fn})(s, height);`);
        const c = shotCamera(shot, (x, z) => g.world.heightAt(x, z));
        const V = g.player.pos.constructor;
        g.player.model.setVisible(false);
        g.debugCamera = { pos: new V(...c.pos), target: new V(...c.target) };
        g.resize();
        for (let i = 0; i < 40; i++) { g.update(1 / 60); g.input.endFrame(); }
        g.render();
      }, { shot: a.shot, fn: shotCamera.toString() });
    } else {
      await page.evaluate(() => {
        document.querySelectorAll('canvas, .hud, .menu').forEach((el) => { el.style.visibility = 'hidden'; });
        document.body.style.background = 'transparent';
        document.documentElement.style.background = 'transparent';
      });
    }
    if (a.logo !== 'none') await page.evaluate((html) => document.body.insertAdjacentHTML('beforeend', html), logoHtml(a.logo === 'only' ? 'center' : a.logo, a.w, a.h));
    await page.waitForTimeout(300);
    if (a.logo === 'only') await page.screenshot({ path: `${storeDir}/${a.id}.png`, omitBackground: true });
    else await page.screenshot({ path: `${storeDir}/${a.id}.jpg`, type: 'jpeg', quality: 90 });
    await page.evaluate(() => document.getElementById('store-logo')?.remove());
    console.log(`${a.name} ${a.w}×${a.h}`);
  }
}

await browser.close();
await server.close();
