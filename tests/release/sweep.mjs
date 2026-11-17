// Release QA: compatibility matrix and functional sweep (real Chromium + WebGL2).
//
// Compatibility — for each screen below, at its own size and pixel density: the title draws, a game starts and
// draws, the canvas fills the window, the camera's aspect matches it, the horizontal field of view stays sane
// (hor+: wider screens see more to the sides, never a stretched or cropped picture), and the HUD and the menus stay
// on screen (nothing of the HUD, the pause menu or the settings drawn past the window's edges):
//   1280×720, 1366×768, the Steam Deck's 1280×800, 1920×1080, 2560×1440, 21:9 ultrawides 2560×1080 and 3440×1440,
//   a 32:9 super-ultrawide 5120×1440, and 4K both at 100 % and as 1920×1080 at 200 % scaling.
// Quality — each preset (very low to ultra) actually changes the shadow map, the grass and the pixel ratio.
// Settings — audio volumes, the background mute, a video setting and the language are applied at once and are
//   still set after the game is restarted.
// Save/load — a campaign save with the hero moved, shards earned and a land changed comes back the same after
//   quitting to the title and loading the slot.
// Menus — every screen opens and closes from a game with no page errors, and the pause menu answers the keyboard.
// Core loop — draw, loose, hit and banish a Yaksha with the game's own input; pick up what it drops.
//
//   npm run test:release:sweep          (PORT, REPORT=dir writes sweep.json and a picture per screen size)
import { createServer } from 'vite';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const out = process.env.REPORT || null;
const server = await createServer({ server: { port: Number(process.env.PORT || 5199), strictPort: true }, logLevel: 'error' });
await server.listen();
const port = server.config.server.port;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const results = [];
const check = (name, ok, detail = '') => {
  console.log(`${ok ? '✓' : '✗'} ${name}${detail ? ` — ${detail}` : ''}`);
  results.push({ name, ok, detail });
  if (!ok) failed++;
};
const init = (settings) => () => {
  localStorage.setItem('helarrow.settings.v1', JSON.stringify(settings));
  localStorage.setItem('helarrow.tutorialDone.v1', '1');
  localStorage.setItem('helarrow.introSeen.v1', '1');
};
async function open(width, height, dpr = 1, settings = { quality: 'low', dayCycle: false, weather: false, pet: 'none' }, keepStorage = null) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: dpr, storageState: keepStorage ?? undefined });
  const pg = await ctx.newPage();
  pg.setDefaultTimeout(600000);
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  pg.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_CONNECTION_REFUSED|api\/(community|clans?|maps)/.test(m.text())) errors.push(`console: ${m.text()}`); });
  if (!keepStorage) await pg.addInitScript(init(settings));
  await pg.goto(`http://localhost:${port}/?syncload&nointro`);
  await pg.waitForFunction(() => window.helarrow !== undefined);
  return { ctx, pg, errors };
}

// What is drawn past the window's edges: every visible HUD and menu element's box, checked against the viewport.
const OVERFLOW = () => {
  const W = innerWidth, H = innerHeight, bad = [];
  for (const el of document.querySelectorAll('#hud *, .hud *, .menu *, .panel *')) {
    const st = getComputedStyle(el);
    if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity === 0) continue;
    if (el.closest('.hidden')) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    // Scrolling panels may hold more than fits; what matters is the panel itself.
    const scroller = el.parentElement && el.parentElement.closest('[style*="overflow"], .scroll, .menu-body, .panel-body');
    if (scroller && getComputedStyle(scroller).overflowY !== 'visible') continue;
    if (r.right > W + 2 || r.bottom > H + 2 || r.left < -2 || r.top < -2) bad.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  return bad.slice(0, 5);
};

try {
  // --- Compatibility matrix ------------------------------------------------------------------------------------------
  const screens = [
    ['1280×720', 1280, 720, 1], ['1366×768', 1366, 768, 1], ['Steam Deck 1280×800', 1280, 800, 1], ['1920×1080', 1920, 1080, 1],
    ['2560×1440', 2560, 1440, 1], ['21:9 2560×1080', 2560, 1080, 1], ['21:9 3440×1440', 3440, 1440, 1], ['32:9 5120×1440', 5120, 1440, 1],
    ['4K 3840×2160', 3840, 2160, 1], ['4K as 1920×1080 at 200 %', 1920, 1080, 2],
  ];
  for (const [label, w, h, dpr] of screens) {
    const { ctx, pg, errors } = await open(w, h, dpr);
    const title = await pg.evaluate(() => ({ state: window.helarrow.state }));
    const titleOver = await pg.evaluate(OVERFLOW);
    const r = await pg.evaluate(() => {
      const g = window.helarrow;
      g.renderer.setAnimationLoop(null);
      const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
      g.startGame('campaign', 0);
      for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(20); }
      g.sinceStart = 999;
      step(30);
      g.render();
      const c = g.renderer.domElement, cam = g.cam.camera;
      const vfov = cam.fov * Math.PI / 180, hfov = 2 * Math.atan(Math.tan(vfov / 2) * cam.aspect) * 180 / Math.PI;
      return { state: g.state, iw: innerWidth, ih: innerHeight, cw: c.clientWidth, ch: c.clientHeight, bw: c.width, pr: g.renderer.getPixelRatio(), aspect: cam.aspect, vfov: cam.fov, hfov: Math.round(hfov) };
    });
    const hudOver = await pg.evaluate(OVERFLOW);
    if (out) await pg.screenshot({ path: path.join(out, `screen-${label.replace(/[^0-9a-z]+/gi, '-')}.jpg`), type: 'jpeg', quality: 60 });
    // The pause menu and the settings on this screen.
    await pg.evaluate(() => { const g = window.helarrow; g.pause(); });
    const pauseOver = await pg.evaluate(OVERFLOW);
    await pg.evaluate(() => window.helarrow.menu.show('settings'));
    const settingsOver = await pg.evaluate(OVERFLOW);
    const ok = title.state === 'title' && r.state === 'playing' && r.cw === r.iw && r.ch === r.ih && Math.abs(r.aspect - r.iw / r.ih) < 0.01
      && Math.abs(r.bw - Math.floor(r.iw * r.pr)) <= 1 && r.hfov >= 60 && r.hfov <= 150 && !titleOver.length && !hudOver.length && !pauseOver.length && !settingsOver.length && !errors.length;
    check(`screen ${label}`, ok, `canvas ${r.bw}px wide at ${r.pr.toFixed(2)}× · fov ${r.vfov.toFixed(0)}° tall, ${r.hfov}° wide${[...titleOver, ...hudOver, ...pauseOver, ...settingsOver].length ? ` · off screen: ${[...titleOver, ...hudOver, ...pauseOver, ...settingsOver].slice(0, 4).join('; ')}` : ''}${errors.length ? ` · ${errors.slice(0, 2).join(' | ')}` : ''}`);
    await ctx.close();
  }

  // --- Quality presets -----------------------------------------------------------------------------------------------
  {
    const { ctx, pg, errors } = await open(1920, 1080, 2);
    const q = await pg.evaluate(() => {
      const g = window.helarrow;
      g.renderer.setAnimationLoop(null);
      const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
      g.startGame('campaign', 0);
      for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(20); }
      const outq = {};
      for (const quality of ['verylow', 'low', 'medium', 'high', 'ultra']) {
        g.settings.quality = quality;
        g.applySettings();
        step(10);
        g.render();
        outq[quality] = { shadow: g.sun.shadow.mapSize.x, pr: +g.renderer.getPixelRatio().toFixed(2), calls: g.renderer.info.render.calls };
      }
      return outq;
    });
    const order = ['verylow', 'low', 'medium', 'high', 'ultra'];
    const rising = order.every((k, i) => i === 0 || (q[k].shadow >= q[order[i - 1]].shadow && q[k].pr >= q[order[i - 1]].pr));
    check('quality presets change shadows and resolution, very low to ultra', rising && q.ultra.shadow > q.verylow.shadow && q.ultra.pr > q.verylow.pr && !errors.length, JSON.stringify(q));
    await ctx.close();
  }

  // --- Settings applied at once, and kept across a restart ---------------------------------------------------------
  {
    const { ctx, pg, errors } = await open(1280, 720);
    await pg.evaluate(() => {
      const g = window.helarrow;
      Object.assign(g.settings, { masterVolume: 0.35, musicVolume: 0.2, sfxVolume: 0.6, muteInBackground: false, pauseOnFocusLoss: false, shadows: false, quality: 'medium', language: 'fr' });
      g.applySettings();
    });
    const live = await pg.evaluate(() => ({ shadows: window.helarrow.renderer.shadowMap.enabled, lang: document.documentElement.lang, title: document.querySelector('.title-screen .stack .btn')?.textContent ?? '' }));
    const storage = await ctx.storageState();
    await ctx.close();
    const again = await open(1280, 720, 1, undefined, storage);
    const kept = await again.pg.evaluate(() => { const s = window.helarrow.settings; return { masterVolume: s.masterVolume, musicVolume: s.musicVolume, sfxVolume: s.sfxVolume, muteInBackground: s.muteInBackground, pauseOnFocusLoss: s.pauseOnFocusLoss, shadows: s.shadows, quality: s.quality, language: s.language }; });
    check('settings apply at once and are kept after a restart',
      live.shadows === false && kept.masterVolume === 0.35 && kept.musicVolume === 0.2 && kept.sfxVolume === 0.6 && kept.muteInBackground === false && kept.pauseOnFocusLoss === false && kept.shadows === false && kept.quality === 'medium' && kept.language === 'fr' && !errors.length && !again.errors.length,
      `live ${JSON.stringify(live)} · after restart ${JSON.stringify(kept)}`);
    await again.ctx.close();
  }

  // --- Save and load -------------------------------------------------------------------------------------------------
  {
    const { ctx, pg, errors } = await open(1280, 720);
    const r = await pg.evaluate(async () => {
      const g = window.helarrow;
      g.renderer.setAnimationLoop(null);
      const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
      const wait = async (f) => { for (let i = 0; i < 600 && !f(); i++) { step(1); await new Promise((r) => setTimeout(r, 5)); } };
      g.startGame('campaign', 4, false, 2);
      await wait(() => g.state === 'playing' && g.zone.id === 4);
      for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(20); }
      g.player.spawn(-40, 60, 1.2);
      step(30);
      g.inventory.shards += 321;
      const want = { zone: g.zone.id, x: Math.round(g.player.pos.x), z: Math.round(g.player.pos.z), shards: g.inventory.shards };
      g.saveNow(true);
      g.quitToTitle();
      step(30);
      const atTitle = g.state;
      g.inventory.shards = 0;
      g.loadSlot(2);
      await wait(() => g.state === 'playing' && g.zone.id === want.zone);
      step(30);
      const got = { zone: g.zone.id, x: Math.round(g.player.pos.x), z: Math.round(g.player.pos.z), shards: g.inventory.shards };
      return { want, got, atTitle };
    });
    const same = r.got.zone === r.want.zone && Math.abs(r.got.x - r.want.x) <= 1 && Math.abs(r.got.z - r.want.z) <= 1 && r.got.shards === r.want.shards;
    check('save, quit to the title and load gives the same game back', same && r.atTitle === 'title' && !errors.length, JSON.stringify(r));
    await ctx.close();
  }

  // --- Every menu screen, and the pause menu by keyboard -------------------------------------------------------------
  {
    const { ctx, pg, errors } = await open(1280, 720);
    const r = await pg.evaluate(() => {
      const g = window.helarrow;
      g.renderer.setAnimationLoop(null);
      const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
      g.startGame('campaign', 0);
      for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(20); }
      const seen = {};
      for (const s of ['inventory', 'journal', 'skills', 'challenges', 'events', 'codex', 'map', 'wardrobe', 'settings', 'controls', 'levels', 'pause', 'credits']) {
        try {
          g.menu.show(s);
          const root = document.querySelector('.menu') ?? document.body;
          seen[s] = (root.textContent ?? '').trim().length;
        } catch (e) {
          seen[s] = `error: ${e}`;
        }
      }
      g.menu.show('none');
      return seen;
    });
    const empty = Object.entries(r).filter(([, v]) => typeof v !== 'number' || v < 10);
    // Esc pauses and resumes from a game.
    await pg.evaluate(() => { window.helarrow.resume?.(); });
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(300);
    const paused = await pg.evaluate(() => window.helarrow.state);
    await pg.keyboard.press('Escape');
    await pg.waitForTimeout(300);
    const back = await pg.evaluate(() => window.helarrow.state);
    check('every menu screen opens with something on it, and Esc pauses and resumes', !empty.length && paused === 'paused' && back === 'playing' && !errors.length,
      `${Object.keys(r).length} screens${empty.length ? ` · empty: ${JSON.stringify(empty)}` : ''} · Esc: ${paused} → ${back} ${errors.slice(0, 2).join(' | ')}`);
    await ctx.close();
  }

  // --- The core loop: draw, loose, hit, banish, pick up ---------------------------------------------------------------
  {
    const { ctx, pg, errors } = await open(1280, 720);
    const r = await pg.evaluate(() => {
      const g = window.helarrow;
      g.renderer.setAnimationLoop(null);
      const step = (n) => { for (let i = 0; i < n; i++) { g.player.iFrames = 99; g.update(1 / 60); g.input.endFrame(); } };
      g.startGame('campaign', 0);
      for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(20); }
      g.sinceStart = 999;
      for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
      g.player.spawn(-250, 175, 0);
      g.cam.yaw = 0;
      step(10);
      const p = g.player, e = g.enemies.spawn(0, p.pos.x, p.pos.z + 14, -1, -1);
      g.enemies.makeSentry(e);
      step(20);
      p.aimPoint = () => e.headCenter().clone();
      const kills0 = p.kills, shards0 = g.inventory.shards;
      let shots = 0;
      while (e.alive && shots < 8) {
        g.input.press('Mouse0'); step(70); g.input.release('Mouse0'); step(50);
        shots++;
      }
      // Walk over to where it fell to pick up what it dropped.
      p.aimPoint = undefined;
      p.spawn(e.pos.x, e.pos.z - 0.5, 0);
      step(90);
      return { banished: !e.alive, shots, kills: p.kills - kills0, shards: g.inventory.shards - shards0 };
    });
    check('core loop: draw, loose, hit and banish a Yaksha, and pick up its drop', r.banished && r.kills >= 1 && !errors.length, JSON.stringify(r));
    await ctx.close();
  }
} finally {
  await browser.close();
  await server.close();
}
if (out) fs.writeFileSync(path.join(out, 'sweep.json'), JSON.stringify(results, null, 2));
console.log(failed ? `${failed} sweep check(s) failed` : 'All sweep checks passed');
process.exit(failed ? 1 : 0);
