/**
 * Steam Deck legibility pass (Phase 9, Deck Verified): opens every main screen at the Deck's
 * 1280×800 and measures the text as it is drawn — the font size times any scale applied to it
 * (UI scale, transforms) — then reports the smallest text on each screen and anything below
 * Valve's guideline of 9 px at 1280×800. Canvas-drawn text (the minimap, the world map's
 * painting) isn't measured; its labels are DOM elements over the canvas.
 *
 * Usage: npm run test:deck            (MIN=9 by default; SHOTS=dir saves a screenshot per screen)
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const MIN = Number(process.env.MIN ?? 9);
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const server = await createServer({ server: { port: 5198, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let failed = 0;

/** The smallest drawn text on the page, and every text below `min` px (in the page). */
function measure(min) {
  const out = [];
  const vw = innerWidth, vh = innerHeight;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.textContent.trim();
    const el = n.parentElement;
    if (!text || !el || seen.has(el)) continue;
    seen.add(el);
    if (el.closest('script,style,noscript,[aria-hidden="true"]')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility !== 'visible' || Number(cs.opacity) < 0.05) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || r.right < 0 || r.bottom < 0 || r.left > vw || r.top > vh) continue;
    // Hidden by an ancestor's display, opacity or a zero-size clip.
    let hidden = false;
    for (let a = el; a && a !== document.body; a = a.parentElement) {
      const s = getComputedStyle(a);
      if (s.display === 'none' || Number(s.opacity) < 0.05) { hidden = true; break; }
    }
    if (hidden) continue;
    // Rendered size: the CSS font size times the scale the element is drawn at.
    const scale = el.offsetHeight > 0 ? r.height / el.offsetHeight : 1;
    const px = parseFloat(cs.fontSize) * scale;
    out.push({ px: Math.round(px * 10) / 10, text: text.slice(0, 40), cls: (el.className && typeof el.className === 'string' ? el.className : el.tagName.toLowerCase()).slice(0, 40) });
  }
  out.sort((a, b) => a.px - b.px);
  return { smallest: out[0] ?? null, small: out.filter((o) => o.px < min), count: out.length };
}

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(180000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false }));
    localStorage.setItem('helarrow.tutorialDone.v1', '1');
    localStorage.setItem('helarrow.introSeen.v1', '1');
  });
  await page.goto('http://localhost:5198/?syncload&nointro');
  await page.waitForFunction(() => window.helarrow !== undefined);

  // Each screen: how to open it from the game object (private methods are reachable at runtime).
  const screens = [
    ['title', 'g.menu.show("title")'],
    ['settings', 'g.menu.returnTo = "title"; g.menu.show("settings")'],
    ['controls', 'g.menu.returnTo = "title"; g.menu.show("controls")'],
    ['codex', 'g.menu.show("title"); g.openCodex()'],
    ['skills', 'g.menu.show("title"); g.openSkills()'],
    ['events', 'g.menu.show("title"); g.openEvents()'],
    ['challenges', 'g.menu.show("title"); g.openChallenges()'],
    ['HUD in play', 'g.startGame("campaign", 0); for (let k = 0; k < 4; k++) { g.cutscene.abort(); step(30); } g.resume?.(); g.menu.show("none")'],
    ['pause', 'g.pause()'],
    ['inventory', 'g.resume(); g.openInventory(false)'],
    ['journal', 'g.resume(); g.openJournal()'],
    ['map', 'g.resume(); g.openMap()'],
  ];
  const results = [];
  for (const [name, open] of screens) {
    const res = await page.evaluate(({ open, min, measureSrc }) => {
      const g = window.helarrow;
      g.renderer.setAnimationLoop(null);
      const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
      try { new Function('g', 'step', open)(g, step); } catch (e) { return { error: String(e) }; }
      step(2);
      return new Function('min', `return (${measureSrc})(min)`)(min);
    }, { open, min: MIN, measureSrc: measure.toString() });
    await page.waitForTimeout(150);
    if (shots) await page.screenshot({ path: `${shots}/deck-${name.replace(/\W+/g, '-')}.png` });
    results.push([name, res]);
  }

  console.log(`Steam Deck legibility at 1280×800 (guideline: at least ${MIN} px)\n`);
  for (const [name, r] of results) {
    if (r.error) { failed++; console.error(`✗ ${name}: could not open (${r.error})`); continue; }
    const s = r.smallest ? `${r.smallest.px} px (“${r.smallest.text}”, .${r.smallest.cls})` : 'no text';
    if (r.small.length) {
      failed++;
      console.error(`✗ ${name}: ${r.small.length} of ${r.count} texts below ${MIN} px; smallest ${s}`);
      for (const o of r.small.slice(0, 8)) console.error(`    ${o.px} px  .${o.cls}  “${o.text}”`);
    } else console.log(`✓ ${name}: ${r.count} texts, smallest ${s}`);
  }
  if (errs.length) { failed++; console.error('✗ page errors:', errs.slice(0, 3).join(' | ')); }
} catch (e) {
  failed++;
  console.error('✗', String(e?.stack ?? e));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
