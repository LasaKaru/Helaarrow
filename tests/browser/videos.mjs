/**
 * The game's videos play with sound (real Chromium).
 *
 *  1. Desktop: with the desktop build's autoplay policy (desktop/main.cjs), a first visit plays the intro film at
 *     once, unmuted at the player's volume, with its sound decoding; Skip returns to the title and marks it seen.
 *  2. Browser: a first visit where the browser holds sound back until a click shows "Play with sound" rather than
 *     playing silently; the click plays it, unmuted.
 *  3. Videos screen: every video in it (the story, the trailer, gameplay, the first trailer) plays with sound and
 *     the Videos screen comes back after.
 *  4. A video that cannot be played falls back (the intro drawn live), without a page error.
 *
 * Usage: npm run test:videos (CHROMIUM_PATH for a sandbox's own Chromium)
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';

const server = await createServer({ server: { port: 5193, strictPort: true, hmr: false }, logLevel: 'error' });
await server.listen();
const url = 'http://localhost:5193/';
const base = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let failed = 0;
const ok = (cond, msg) => { if (cond) console.log('✓', msg); else { failed++; console.error('✗', msg); } };

/** What the open video is doing. */
const state = (pg) => pg.evaluate(() => {
  const v = document.querySelector('.video-player video');
  return v ? { src: v.currentSrc, paused: v.paused, muted: v.muted, volume: v.volume, t: v.currentTime, audio: v.webkitAudioDecodedByteCount ?? 0, start: !document.querySelector('.vp-start')?.classList.contains('hidden') } : null;
});
/** Playing for real: time moving and sound decoding, unmuted. */
async function playing(pg, label) {
  await pg.waitForFunction(() => { const v = document.querySelector('.video-player video'); return v && v.currentTime > 1.2 && (v.webkitAudioDecodedByteCount ?? 0) > 0; }, null, { timeout: 60000 }).catch(() => {});
  const s = await state(pg);
  ok(s && !s.paused && s.t > 1.2, `${label}: plays (${s ? s.t.toFixed(1) : '-'} s)`);
  ok(s && !s.muted && s.volume > 0.3, `${label}: unmuted at the player's volume (${s?.volume})`);
  ok(s && s.audio > 0, `${label}: its sound decodes (${s?.audio} bytes)`);
}

async function page(args, init) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: [...base, ...args] });
  const pg = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  pg.on('pageerror', (e) => errors.push(e.message));
  await pg.addInitScript(init ?? (() => {}));
  await pg.goto(url);
  await pg.waitForFunction(() => window.helarrow !== undefined, null, { timeout: 300000 });
  return { browser, pg, errors };
}

try {
  // 1. The desktop build's policy: sound at once.
  {
    const { browser, pg, errors } = await page(['--autoplay-policy=no-user-gesture-required']);
    await pg.waitForSelector('.video-player video', { timeout: 60000 });
    const s = await state(pg);
    ok(s?.src.endsWith('/video/intro.webm'), 'desktop: the first visit opens the intro film');
    ok(s && !s.start, 'desktop: no "Play with sound" button (it starts by itself)');
    await playing(pg, 'desktop intro');
    await pg.keyboard.press('Escape');
    await pg.waitForFunction(() => !document.querySelector('.video-player:not(.vp-out)'), null, { timeout: 10000 }).catch(() => {});
    const after = await pg.evaluate(() => ({ seen: localStorage.getItem('helarrow.introSeen.v1'), title: !!document.querySelector('.panel .logo, .title') }));
    ok(after.seen === '1', 'desktop: Skip marks the intro seen');
    ok(errors.length === 0, `desktop: no page errors${errors.length ? ` (${errors[0]})` : ''}`);
    await browser.close();
  }
  // 2. A browser that wants a click first.
  {
    const { browser, pg, errors } = await page(['--autoplay-policy=document-user-activation-required']);
    await pg.waitForSelector('.video-player video', { timeout: 60000 });
    await pg.waitForSelector('.vp-start:not(.hidden)', { timeout: 20000 }).catch(() => {});
    const s = await state(pg);
    ok(s?.start === true, 'browser: "Play with sound" is offered instead of silent playback');
    ok(s?.paused === true, 'browser: nothing plays silently meanwhile');
    await pg.click('.vp-start');
    await playing(pg, 'browser intro after the click');
    ok(errors.length === 0, `browser: no page errors${errors.length ? ` (${errors[0]})` : ''}`);
    await browser.close();
  }
  // 3. Every video on the Videos screen.
  {
    const { browser, pg, errors } = await page(['--autoplay-policy=no-user-gesture-required'], () => localStorage.setItem('helarrow.introSeen.v1', '1'));
    const n = await pg.evaluate(() => { window.helarrow.menu.show('videos'); return document.querySelectorAll('.video-card').length; });
    ok(n === 4, `videos screen: four videos (${n})`);
    for (let i = 0; i < n; i++) {
      await pg.evaluate(() => window.helarrow.menu.show('videos'));
      const name = await pg.evaluate((k) => document.querySelectorAll('.video-card')[k].querySelector('.video-name').textContent, i);
      const thumb = await pg.evaluate((k) => { const im = document.querySelectorAll('.video-card')[k].querySelector('img'); return im.complete ? im.naturalWidth : new Promise((r) => { im.onload = () => r(im.naturalWidth); im.onerror = () => r(0); }); }, i);
      ok(thumb > 0, `${name}: its poster loads`);
      await pg.evaluate((k) => document.querySelectorAll('.video-card')[k].click(), i);
      await pg.waitForSelector('.video-player video', { timeout: 20000 });
      await playing(pg, name);
      await pg.keyboard.press('Escape');
      await pg.waitForFunction(() => !!document.querySelector('.videos .video-grid'), null, { timeout: 10000 }).catch(() => {});
      ok(await pg.evaluate(() => !!document.querySelector('.videos .video-grid')), `${name}: the Videos screen comes back`);
    }
    ok(errors.length === 0, `videos screen: no page errors${errors.length ? ` (${errors[0]})` : ''}`);
    await browser.close();
  }
  // 4. A film that cannot be played: the intro drawn live instead.
  {
    const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: [...base, '--autoplay-policy=no-user-gesture-required'] });
    const pg = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors = [];
    pg.on('pageerror', (e) => errors.push(e.message));
    await pg.route('**/video/intro.webm', (r) => r.fulfill({ status: 404, body: '' }));
    await pg.goto(url);
    await pg.waitForFunction(() => window.helarrow?.intro, null, { timeout: 120000 }).catch(() => {});
    ok(await pg.evaluate(() => !!window.helarrow?.intro), 'missing film: the intro is drawn live instead');
    ok(errors.length === 0, `missing film: no page errors${errors.length ? ` (${errors[0]})` : ''}`);
    await browser.close();
  }
} finally {
  await server.close();
}
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
