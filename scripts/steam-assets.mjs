// Renders the Steam release art (F50) from the game itself:
//   desktop/steam/achievements/icons/<API>.jpg and <API>_locked.jpg (256×256)
//   desktop/steam/store/<asset>.jpg (every store and library image, see shared/storeassets.ts)
//   desktop/steam/store/library_logo.png (transparent)
// Run: npm run steam:assets   (needs Playwright's Chromium; takes a few minutes)
//      npm run steam:assets store header_capsule,main_capsule   (only these store images)
import fs from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { ACHIEVEMENTS } from '../shared/achievements.ts';
import { steamApiName } from '../shared/steam.ts';
import { STORE_ASSETS, heroCamera, shotCamera } from '../shared/storeassets.ts';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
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

// --- Store and library art, rendered in the game and finished by hand (G30) ---------------------------
/**
 * The finishing pass, run in the page over the game's render: a warm paper
 * grade, a dry-brush ink vignette, paper grain, then (unless `logo` is
 * 'none') the ragged red sun, the outlined HELARROW title with its හෙළ
 * seal, and the tagline on a torn paper strip. 'only' draws just the title
 * and seal on transparency (the library logo).
 */
function finishArt(src, w, h, logo) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  let seed = 1234567;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  if (src) {
    // Grade: a touch more contrast and colour, then warm paper.
    g.filter = 'contrast(1.12) saturate(1.18) brightness(0.98)';
    g.drawImage(src, 0, 0, w, h);
    g.filter = 'none';
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = 'rgba(240, 222, 188, 0.35)';
    g.fillRect(0, 0, w, h);
    // Dry-brush vignette: soft dark corners, then ragged ink strokes along each edge.
    const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
    v.addColorStop(0, 'rgba(255,255,255,0)');
    v.addColorStop(1, 'rgba(70, 50, 35, 0.55)');
    g.fillStyle = v;
    g.fillRect(0, 0, w, h);
    const m = Math.min(w, h);
    g.lineCap = 'round';
    for (let edge = 0; edge < 4; edge++) {
      const n = Math.round((edge % 2 ? h : w) / m * 18);
      for (let i = 0; i < n; i++) {
        const t = rnd(), len = m * (0.08 + rnd() * 0.18), depth = m * (0.005 + rnd() * 0.035);
        g.strokeStyle = `rgba(30, 22, 16, ${0.12 + rnd() * 0.2})`;
        g.lineWidth = m * (0.004 + rnd() * 0.016);
        g.beginPath();
        if (edge === 0) { g.moveTo(t * w, depth); g.lineTo(t * w + len, depth + (rnd() - 0.5) * m * 0.02); }
        else if (edge === 1) { g.moveTo(w - depth, t * h); g.lineTo(w - depth + (rnd() - 0.5) * m * 0.02, t * h + len); }
        else if (edge === 2) { g.moveTo(t * w, h - depth); g.lineTo(t * w + len, h - depth + (rnd() - 0.5) * m * 0.02); }
        else { g.moveTo(depth, t * h); g.lineTo(depth + (rnd() - 0.5) * m * 0.02, t * h + len); }
        g.stroke();
      }
    }
    // Paper grain.
    g.globalCompositeOperation = 'overlay';
    const grain = document.createElement('canvas');
    grain.width = grain.height = 128;
    const gg = grain.getContext('2d');
    const img = gg.createImageData(128, 128);
    for (let i = 0; i < img.data.length; i += 4) { const k = 110 + rnd() * 50; img.data[i] = img.data[i + 1] = img.data[i + 2] = k; img.data[i + 3] = 60; }
    gg.putImageData(img, 0, 0);
    g.fillStyle = g.createPattern(grain, 'repeat');
    g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  }
  if (logo === 'none') return c;
  // Title layout.
  const size = Math.round(Math.min(w * (logo === 'left' ? 0.13 : 0.15), h * 0.24));
  g.font = `${size}px Bangers, Impact, sans-serif`;
  const tw = g.measureText('HELARROW').width;
  const cx = logo === 'left' ? w * 0.06 + tw / 2 : w / 2;
  const cy = logo === 'bottom' ? h - size * (h > 500 ? 1.15 : 0.95) : h / 2 - (logo === 'left' ? size * 0.12 : 0);
  // The red sun behind the title, its edge bleeding like ink on paper.
  if (logo !== 'only') {
    const r = size * 1.05;
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.fillStyle = 'rgba(214, 28, 44, 0.92)';
    g.beginPath();
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2, k = r * (1 + (rnd() - 0.5) * 0.035);
      const x = cx + tw * 0.18 + Math.cos(a) * k, y = cy - size * 0.35 + Math.sin(a) * k;
      if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.fill();
    g.restore();
  }
  // The title: paper-white letters, a heavy ink outline and the red offset print.
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  const off = size * 0.05;
  g.fillStyle = '#e0102f';
  g.fillText('HELARROW', cx + off, cy + off);
  g.strokeStyle = '#111';
  g.lineWidth = size * 0.11;
  g.strokeText('HELARROW', cx, cy);
  g.fillStyle = '#f4efe4';
  g.fillText('HELARROW', cx, cy);
  // The seal: හෙළ (Hela) cut in a red stamp at the title's shoulder.
  const sealS = size * 0.55, sx = cx + tw / 2 + size * 0.12, sy = cy - size * 0.92;
  g.save();
  g.translate(sx + sealS / 2, sy + sealS / 2);
  g.rotate(-0.08);
  g.fillStyle = '#c8141f';
  g.beginPath();
  g.roundRect(-sealS / 2, -sealS / 2, sealS, sealS, sealS * 0.12);
  g.fill();
  g.strokeStyle = '#f4efe4';
  g.lineWidth = sealS * 0.06;
  g.strokeRect(-sealS * 0.38, -sealS * 0.38, sealS * 0.76, sealS * 0.76);
  g.fillStyle = '#f4efe4';
  g.font = `bold ${Math.round(sealS * 0.42)}px "Noto Sans Sinhala", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('හෙළ', 0, sealS * 0.03);
  g.restore();
  // The tagline on a torn paper strip, where there is room for it.
  if (logo !== 'only' && h >= 300) {
    const ts = Math.round(size * 0.21);
    g.font = `${ts}px "Permanent Marker", sans-serif`;
    const line = 'Draw the line. Loose the arrow.';
    const lw = g.measureText(line).width;
    const lx = logo === 'left' ? w * 0.06 : cx - lw / 2 - ts * 0.6, ly = cy + size * 0.22;
    g.save();
    g.translate(lx, ly);
    g.rotate(-0.015);
    g.fillStyle = '#f2ead8';
    g.shadowColor = 'rgba(0,0,0,0.25)';
    g.shadowOffsetY = ts * 0.12;
    g.beginPath();
    const stripW = lw + ts * 1.2, stripH = ts * 1.5;
    g.moveTo(0, 0);
    for (let x = 0; x <= stripW; x += ts * 0.3) g.lineTo(x, (rnd() - 0.5) * ts * 0.12);
    for (let x = stripW; x >= 0; x -= ts * 0.3) g.lineTo(x, stripH + (rnd() - 0.5) * ts * 0.12);
    g.closePath();
    g.fill();
    g.shadowColor = 'transparent';
    g.fillStyle = '#16120e';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(line, ts * 0.6, stripH / 2);
    g.restore();
  }
  return c;
}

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
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(['64px Bangers', '32px "Permanent Marker"', 'bold 32px "Noto Sans Sinhala"'].map((f) => document.fonts.load(f, 'HELARROW හෙළ')));
  });
  const pick = (process.argv[3] ?? '').split(',').filter(Boolean);
  for (const a of STORE_ASSETS) {
    if (pick.length && !pick.includes(a.id)) continue;
    await page.setViewportSize({ width: a.w, height: a.h });
    const zone = a.hero?.zone ?? a.shot?.zone;
    if (zone !== undefined) {
      await page.evaluate((zone) => {
        const g = window.helarrow;
        g.renderer.setAnimationLoop(null);
        if (g.state === 'title' || g.zone.id !== zone) g.startGame('campaign', zone);
        g.cutscene.abort();
        g.menu.show('none');
        g.hud.show(false);
      }, zone);
      await page.evaluate(({ shot, hero, shotFn, heroFn }) => {
        const g = window.helarrow;
        const V = g.player.pos.constructor;
        const height = (x, z) => g.world.heightAt(x, z);
        if (hero) {
          // Key art: the archer at full draw in the foreground, the landmark behind.
          const k = new Function('s', 'height', `return (${heroFn})(s, height);`)(hero, height);
          g.player.model.setVisible(true);
          if (g.pets?.group) g.pets.group.visible = false;
          g.player.pos.set(...k.hero);
          g.debugCamera = { pos: new V(...k.pos), target: new V(...k.target) };
          g.resize();
          for (let i = 0; i < 40; i++) { g.player.pos.set(...k.hero); g.player.health = g.player.maxHealth; g.update(1 / 60); g.input.endFrame(); }
          const anim = { ...g.player.pose().anim, upper: 'bow', action: 1, actionStage: 0, speed: 0, grounded: true, crouch: 0, emote: -1, roll: -1, fall: 0, flinch: 0, aimPitch: Math.asin(k.aim[1]), lookYaw: 0 };
          // Hold the pose long enough for the cape to settle in the wind.
          for (let i = 0; i < 90; i++) g.player.applyPose(k.hero[0], k.hero[1], k.hero[2], k.heroYaw, anim, k.aim, true, 1 / 60);
        } else {
          const c = new Function('s', 'height', `return (${shotFn})(s, height);`)(shot, height);
          g.player.model.setVisible(false);
          if (g.pets?.group) g.pets.group.visible = false;
          g.debugCamera = { pos: new V(...c.pos), target: new V(...c.target) };
          g.resize();
          for (let i = 0; i < 40; i++) { g.update(1 / 60); g.input.endFrame(); }
        }
        g.render();
      }, { shot: a.shot, hero: a.hero ?? null, shotFn: shotCamera.toString(), heroFn: heroCamera.toString() });
    }
    // Finish by hand over a copy of the render (read right after drawing it, while the frame is current).
    await page.evaluate(({ fn, w, h, logo, has3d }) => {
      const finish = new Function(`return (${fn})`)();
      const g = window.helarrow;
      if (has3d) g.render();
      const out = finish(has3d ? g.renderer.domElement : null, w, h, logo);
      out.id = 'store-art';
      out.style.cssText = 'position:fixed;inset:0;z-index:100;width:100vw;height:100vh';
      document.querySelectorAll('canvas:not(#store-art), .hud, .menu').forEach((el) => { el.style.visibility = 'hidden'; });
      if (!has3d) { document.body.style.background = 'transparent'; document.documentElement.style.background = 'transparent'; }
      document.body.append(out);
    }, { fn: finishArt.toString(), w: a.w, h: a.h, logo: a.logo, has3d: zone !== undefined });
    await page.waitForTimeout(200);
    if (a.logo === 'only') await page.screenshot({ path: `${storeDir}/${a.id}.png`, omitBackground: true });
    else await page.screenshot({ path: `${storeDir}/${a.id}.jpg`, type: 'jpeg', quality: 92 });
    await page.evaluate(() => {
      document.getElementById('store-art')?.remove();
      document.querySelectorAll('canvas, .hud, .menu').forEach((el) => { el.style.visibility = ''; });
    });
    console.log(`${a.name} ${a.w}×${a.h}`);
  }
}

await browser.close();
await server.close();
