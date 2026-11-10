// Renders the Steam Trading Card set (W6) from the game itself, into desktop/steam/cards/:
//   card_<hero>_large.jpg (1920×1080) and card_<hero>_small.png (206×184)  — a hero at full draw before their land
//   bg_<place>.jpg (1920×1080)                                             — profile backgrounds
//   emoticon_<name>_54.png and _18.png                                     — chat emoticons
//   badge_1..5.png and badge_foil.png (80×80)                              — the badge levels
// See shared/tradingcards.ts for the set and docs/WORLDWIDE.md (W6) for uploading it.
// Run: npm run steam:cards -- [cards|backgrounds|emoticons|badges] [--force] [--id=card_nila]   (needs Playwright's Chromium;
// pictures already rendered are kept unless --force, so an interrupted run picks up where it stopped)
import fs from 'node:fs';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { BADGES, CARD_SPEC, EMOTICONS, PROFILE_BACKGROUNDS, TRADING_CARDS, cardFiles } from '../shared/tradingcards.ts';
import { HEROES } from '../shared/heroes.ts';
import { heroCamera, shotCamera } from '../shared/storeassets.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = `${root}desktop/steam/cards`;
fs.mkdirSync(outDir, { recursive: true });
const force = process.argv.includes('--force');
const only = process.argv.slice(2).find((a) => !a.startsWith('--'));
const onlyId = process.argv.find((a) => a.startsWith('--id='))?.slice(5);
const want = (k) => !only || only === k;
const save = (name, dataUrl) => fs.writeFileSync(`${outDir}/${name}`, Buffer.from(dataUrl.split(',')[1], 'base64'));

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

/** An ink-ringed paper disc with an emoji (emoticons and badges); runs in the page. */
function drawSeal(size, emoji, rings, foil) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const s = size / 256;
  g.scale(s, s);
  g.beginPath();
  g.arc(128, 128, 120, 0, Math.PI * 2);
  if (foil) {
    const gr = g.createLinearGradient(0, 0, 256, 256);
    gr.addColorStop(0, '#f7e3a1'); gr.addColorStop(0.45, '#d4a73a'); gr.addColorStop(0.55, '#fff3c4'); gr.addColorStop(1, '#b8862a');
    g.fillStyle = gr;
  } else g.fillStyle = '#efede6';
  g.fill();
  for (let r = 0; r < rings; r++) {
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.lineWidth = 7 - r * 0.6 + (i % 3);
      g.strokeStyle = r === 0 ? 'rgba(224,16,47,0.9)' : foil ? 'rgba(90,60,10,0.85)' : 'rgba(17,17,17,0.85)';
      const rad = 112 - r * 13 + Math.sin(i * 2.1 + r) * 2;
      const a0 = (i * 1.1 + r * 0.7) % (Math.PI * 2);
      g.arc(128, 128, rad, a0, a0 + Math.PI * 1.4);
      g.stroke();
    }
  }
  const e = rings >= 4 ? 96 : 120;
  g.font = `${e}px "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(emoji, 128, 138);
  return c.toDataURL('image/png');
}

if (want('emoticons') || want('badges')) {
  const page = await browser.newPage({ viewport: { width: 300, height: 300 } });
  await page.goto('about:blank');
  await page.evaluate(() => document.fonts.load('120px "Noto Color Emoji"', '🏹'));
  if (want('emoticons')) {
    for (const e of EMOTICONS) {
      for (const size of [CARD_SPEC.emoticonLarge, CARD_SPEC.emoticonSmall]) {
        // Small emoticons keep only the symbol: rings turn to mush at 18 px.
        save(`emoticon_${e.id}_${size}.png`, await page.evaluate(({ fn, size, emoji }) => new Function(`return (${fn})`)()(size, emoji, size > 30 ? 1 : 0, false), { fn: drawSeal.toString(), size, emoji: e.emoji }));
      }
    }
    console.log(`${EMOTICONS.length} emoticons`);
  }
  if (want('badges')) {
    for (const b of BADGES) {
      save(`badge_${b.level}.png`, await page.evaluate(({ fn, size, b }) => new Function(`return (${fn})`)()(size, b.emoji, b.rings, b.level === 'foil'), { fn: drawSeal.toString(), size: CARD_SPEC.badge, b }));
    }
    console.log(`${BADGES.length} badges`);
  }
  await page.close();
}

/** Grade the render like the store art, then (for a card) the name strip; runs in the page. */
function finishCard(src, w, h, name, title) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.filter = 'contrast(1.12) saturate(1.18) brightness(0.98)';
  g.drawImage(src, 0, 0, w, h);
  g.filter = 'none';
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = 'rgba(240, 222, 188, 0.35)';
  g.fillRect(0, 0, w, h);
  const v = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) * 0.62);
  v.addColorStop(0, 'rgba(255,255,255,0)');
  v.addColorStop(1, 'rgba(70, 50, 35, 0.5)');
  g.fillStyle = v;
  g.fillRect(0, 0, w, h);
  g.globalCompositeOperation = 'source-over';
  if (!name) return c;
  // The name on a torn paper strip at the bottom left, the title under it in marker.
  const ns = Math.round(h * 0.09), ts = Math.round(h * 0.035);
  g.font = `${ns}px Bangers, Impact, sans-serif`;
  const nw = g.measureText(name).width;
  g.font = `${ts}px "Permanent Marker", sans-serif`;
  const tw = g.measureText(title).width;
  const sw = Math.max(nw, tw) + ns * 0.9, sh = ns * 1.05 + ts * 1.6, x = w * 0.05, y = h - sh - h * 0.07;
  let seed = 99;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.save();
  g.translate(x, y);
  g.rotate(-0.015);
  g.fillStyle = '#f2ead8';
  g.shadowColor = 'rgba(0,0,0,0.3)';
  g.shadowOffsetY = ts * 0.2;
  g.beginPath();
  g.moveTo(0, 0);
  for (let i = 0; i <= sw; i += ts * 0.4) g.lineTo(i, (rnd() - 0.5) * ts * 0.25);
  for (let i = sw; i >= 0; i -= ts * 0.4) g.lineTo(i, sh + (rnd() - 0.5) * ts * 0.25);
  g.closePath();
  g.fill();
  g.shadowColor = 'transparent';
  g.textBaseline = 'alphabetic';
  g.font = `${ns}px Bangers, Impact, sans-serif`;
  g.fillStyle = '#e0102f';
  g.fillText(name, ns * 0.45 + ns * 0.04, ns * 1.0 + ns * 0.04);
  g.fillStyle = '#16120e';
  g.fillText(name, ns * 0.45, ns * 1.0);
  g.font = `${ts}px "Permanent Marker", sans-serif`;
  g.fillText(title, ns * 0.45, ns * 1.0 + ts * 1.25);
  g.restore();
  return c;
}

if (want('cards') || want('backgrounds')) {
  const server = await createServer({ root, server: { port: 5191, strictPort: true }, logLevel: 'error' });
  await server.listen();
  const { w, h } = CARD_SPEC.cardLarge;
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.setDefaultTimeout(900000);
  page.on('console', (m) => { if (m.text().includes('line of sight') || m.text().includes('camera debug')) console.log(m.text()); });
  await page.addInitScript(() => {
    localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'high', dayCycle: false, weather: false, season: 'summer', hints: false }));
    localStorage.setItem('helarrow.tutorialDone.v1', '1');
    localStorage.setItem('helarrow.introSeen.v1', '1');
  });
  await page.goto('http://localhost:5191/?syncload&nointro');
  await page.waitForFunction(() => window.helarrow !== undefined);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(['64px Bangers', '32px "Permanent Marker"'].map((f) => document.fonts.load(f, 'HELARROW')));
  });
  const shots = [
    ...(want('cards') ? TRADING_CARDS.map((c) => ({ kind: 'card', id: c.id, zone: c.shot.zone, hero: c.shot, look: HEROES.find((x) => x.id === c.hero)?.look, name: c.name, title: c.title, files: cardFiles(c) })) : []),
    ...(want('backgrounds') ? PROFILE_BACKGROUNDS.map((b) => ({ kind: 'bg', id: b.id, zone: b.shot.zone, shot: b.shot })) : []),
  ];
  for (const s of shots) {
    if (onlyId && s.id !== onlyId) continue;
    // Resumable: a picture already on disk is kept unless --force (rendering a land in software takes minutes).
    const out = s.kind === 'bg' ? `${s.id}.jpg` : s.files.large;
    if (!force && fs.existsSync(`${outDir}/${out}`)) continue;
    await page.evaluate((zone) => {
      const g = window.helarrow;
      g.renderer.setAnimationLoop(null);
      if (g.state === 'title' || g.zone.id !== zone) g.startGame('campaign', zone);
      g.cutscene.abort();
      g.menu.show('none');
      g.hud.show(false);
    }, s.zone);
    const url = await page.evaluate(async ({ s, shotFn, heroFn, finishFn, w, h, debug }) => {
      const g = window.helarrow;
      const V = g.player.pos.constructor;
      const height = (x, z) => g.world.heightAt(x, z);
      if (g.pets?.group) g.pets.group.visible = false;
      if (s.hero) {
        const k = new Function('s', 'height', `return (${heroFn})(s, height);`)(s.hero, height);
        // A card is the hero and a landmark: the countryside clutter (farmsteads, field walls, ruins) stays out of it.
        const countryside = g.world.group.getObjectByName('countryside');
        if (countryside) countryside.visible = false;
        if (s.look) g.player.model.applyLook(s.look);
        g.player.model.setVisible(true);
        g.player.pos.set(...k.hero);
        g.debugCamera = { pos: new V(...k.pos), target: new V(...k.target) };
        g.resize();
        for (let i = 0; i < 40; i++) { g.player.pos.set(...k.hero); g.player.health = g.player.maxHealth; g.update(1 / 60); g.input.endFrame(); }
        const anim = { ...g.player.pose().anim, upper: 'bow', action: 1, actionStage: 0, speed: 0, grounded: true, crouch: 0, emote: -1, roll: -1, fall: 0, flinch: 0, aimPitch: Math.asin(k.aim[1]), lookYaw: 0 };
        for (let i = 0; i < 90; i++) g.player.applyPose(k.hero[0], k.hero[1], k.hero[2], k.heroYaw, anim, k.aim, true, 1 / 60);
        // Clear the view: hide any tree or rock standing between the camera and the archer, and part the grass along
        // the line of sight, so the card shows the whole hero (the shot itself stays as composed).
        const cam = new V(...k.pos);
        const marks = [0.2, 0.9, 1.6].map((y) => new V(k.hero[0], k.hero[1] + y, k.hero[2]));
        const M = g.world.group.matrixWorld.constructor;
        const mx = new M(), c = new V(), d = new V(), q = new V();
        let hidden = 0;
        g.world.group.traverse((o) => {
          if (!o.isInstancedMesh) return;
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          const bs = o.geometry.boundingSphere;
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, mx);
            const sc = Math.max(mx.elements[0] ** 2 + mx.elements[1] ** 2 + mx.elements[2] ** 2, mx.elements[4] ** 2 + mx.elements[5] ** 2 + mx.elements[6] ** 2, mx.elements[8] ** 2 + mx.elements[9] ** 2 + mx.elements[10] ** 2) ** 0.5;
            if (sc === 0) continue;
            c.copy(bs.center).applyMatrix4(mx).applyMatrix4(o.matrixWorld);
            const r = bs.radius * sc * 0.85;
            for (const t of marks) {
              d.subVectors(t, cam);
              const len = d.length();
              d.divideScalar(len);
              const along = q.subVectors(c, cam).dot(d);
              if (along < -r || along > len - 0.8) continue;
              if (q.sub(d.clone().multiplyScalar(along)).length() < r) {
                mx.makeScale(0, 0, 0);
                o.setMatrixAt(i, mx);
                o.instanceMatrix.needsUpdate = true;
                hidden++;
                break;
              }
            }
          }
        });
        const push = [];
        for (let j = 1; j <= 8; j++) {
          const f = j / 8;
          push.push({ x: cam.x + (k.hero[0] - cam.x) * f, y: k.hero[1], z: cam.z + (k.hero[2] - cam.z) * f, r: 1.6 });
        }
        g.grass?.setPushers(push);
        console.log(`${s.id}: cleared ${hidden} instances from the line of sight`);
      } else {
        const c = new Function('s', 'height', `return (${shotFn})(s, height);`)(s.shot, height);
        g.player.model.setVisible(false);
        g.debugCamera = { pos: new V(...c.pos), target: new V(...c.target) };
        g.resize();
        for (let i = 0; i < 40; i++) { g.update(1 / 60); g.input.endFrame(); }
      }
      g.render();
      if (debug) {
        // --debug: name whatever sits close in front of the camera across the frame.
        const T = await import(performance.getEntriesByType('resource').map((e) => e.name).find((u) => /\/deps\/three\.js/.test(u)));
        const ray = new T.Raycaster();
        const cam = g.cam.camera;
        const seen = new Map();
        for (let gx = 0; gx <= 8; gx++) for (let gy = 0; gy <= 4; gy++) {
          ray.setFromCamera({ x: gx / 4 - 1, y: gy / 2 - 1 }, cam);
          const hit = ray.intersectObjects(g.scene.children, true).find((i) => i.object.visible && i.distance < 6);
          if (!hit) continue;
          const path = []; for (let o = hit.object; o; o = o.parent) path.push(`${o.type}${o.name ? ':' + o.name : ''}`);
          seen.set(path.join(' < '), (seen.get(path.join(' < ')) ?? 0) + 1);
        }
        console.log(`${s.id} camera debug: ${JSON.stringify([...seen])} cam ${cam.position.toArray().map((v) => v.toFixed(1))}`);
      }
      const finish = new Function(`return (${finishFn})`)();
      return finish(g.renderer.domElement, w, h, s.name ?? '', s.title ?? '').toDataURL('image/jpeg', 0.92);
    }, { s, shotFn: shotCamera.toString(), heroFn: heroCamera.toString(), finishFn: finishCard.toString(), w, h, debug: process.argv.includes('--debug') });
    if (s.kind === 'bg') {
      save(`${s.id}.jpg`, url);
    } else {
      save(s.files.large, url);
      // The small card: the middle of the large picture, without the name strip (Steam prints the name under it).
      const small = await page.evaluate(async ({ url, sw, sh }) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = sw; c.height = sh;
        const cw = img.height * 0.8 * (sw / sh), ch = img.height * 0.8;
        c.getContext('2d').drawImage(img, (img.width - cw) / 2, img.height * 0.05, cw, ch, 0, 0, sw, sh);
        return c.toDataURL('image/png');
      }, { url, sw: CARD_SPEC.cardSmall.w, sh: CARD_SPEC.cardSmall.h });
      save(s.files.small, small);
    }
    console.log(`${s.kind} ${s.id}`);
  }
  await server.close();
}

await browser.close();
