/**
 * Browser test-suite (real Chromium + WebGL2):
 *   1. GPU/CPU terrain parity for every zone (grass vs physics agree).
 *   2. Boot + start every zone + a scripted burst of gameplay with no page errors.
 *   3. The optional WebGPU renderer boots and plays a zone (on its WebGL2 backend).
 *   4–5. Graphics detection, Steam co-op relay, gyro and the arrow cam.
 *   6. The narrated intro: every caption and the tagline spoken from recorded takes.
 *   7. The soundscape: land ambience, ground underfoot, pause / down / reborn muffling.
 *   8. Squad tactics: a warband spreads round the player.
 *   9. Warden set piece: arena turns, weak points, the kneel and the finishing headshot.
 *  10. Trick shots: a ricochet off a wall and a Yakka pinned to the wall behind it.
 *  11. Tales: clear places for every tale, and one played to its ending.
 *  12. Authored clips: heroes and Yakshas move on baked clips, heads turn, the dead fall on a clip.
 *  13. Recorded sounds: the CC0 recordings decode and play over the synthesis.
 *  14. First person: a steady eye, no carried bow in the way.
 *  15. Long life: the Events screen, the New Game+ remix and Ink Unbound, the featured photos.
 *  16–26. Steam timeline, characters and rules, roadside camps of human factions, their fighting roles, morale and prisoners, forts, the newest lands' Yaksha families and heroes, trades, props.
 * Usage: npm run test:browser   (set SHOTS=dir to save screenshots)
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';

const shots = process.env.SHOTS;
const server = await createServer({ server: { port: 5199, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let failed = 0;
const fail = (msg) => { failed++; console.error('✗', msg); };
const ok = (msg) => console.log('✓', msg);
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  page.setDefaultTimeout(180000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false })); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await page.goto('http://localhost:5199/?syncload');
  await page.waitForFunction(() => window.helarrow !== undefined);

  // 1. Terrain parity.
  const parity = await page.evaluate(async () => {
    const T = await import('/shared/terrain.ts');
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    gl.getExtension('EXT_color_buffer_float');
    const N = 256;
    const pts = [];
    for (let i = 0; i < N; i++) pts.push([(Math.sin(i * 12.9898) * 0.5) * 900, (Math.cos(i * 78.233) * 0.5) * 900]);
    const vs = `#version 300 es
      in vec2 aPos; in vec2 aP; out vec2 vP;
      void main() { vP = aP; gl_Position = vec4(aPos, 0.0, 1.0); gl_PointSize = 1.0; }`;
    const fs = `#version 300 es
      precision highp float;
      ${T.TERRAIN_GLSL}
      in vec2 vP; out vec4 o;
      void main() { o = vec4(terrainHeight(vP), grassMask(vP), 0.0, 1.0); }`;
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(prog);
    gl.useProgram(prog);
    const pos = new Float32Array(N * 2), pp = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { pos[i * 2] = ((i + 0.5) / N) * 2 - 1; pos[i * 2 + 1] = 0; pp[i * 2] = pts[i][0]; pp[i * 2 + 1] = pts[i][1]; }
    const buf = (data, name) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); const l = gl.getAttribLocation(prog, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0); };
    buf(pos, 'aPos'); buf(pp, 'aP');
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, N, 1, 0, gl.RGBA, gl.FLOAT, null);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, N, 1);
    const out = {};
    for (const zone of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]) {
      gl.uniform1f(gl.getUniformLocation(prog, 'uZone'), zone);
      gl.drawArrays(gl.POINTS, 0, N);
      const px = new Float32Array(N * 4);
      gl.readPixels(0, 0, N, 1, gl.RGBA, gl.FLOAT, px);
      T.setTerrainZone(zone);
      let maxH = 0, maxM = 0;
      for (let i = 0; i < N; i++) {
        maxH = Math.max(maxH, Math.abs(px[i * 4] - T.terrainHeight(pts[i][0], pts[i][1])));
        maxM = Math.max(maxM, Math.abs(px[i * 4 + 1] - T.grassDensity(pts[i][0], pts[i][1])));
      }
      out[zone] = { maxH, maxM };
    }
    T.setTerrainZone(0);
    return out;
  });
  for (const [zone, r] of Object.entries(parity)) {
    // Floating-point floor()/fract() can flip on exact step edges; allow one terrace step there.
    if (r.maxH < 0.05 && r.maxM < 0.02) ok(`terrain parity zone ${zone} (Δh=${r.maxH.toExponential(1)}, Δmask=${r.maxM.toExponential(1)})`);
    else fail(`terrain parity zone ${zone}: Δh=${r.maxH}, Δmask=${r.maxM}`);
  }

  // 2. Boot every zone and play a little.
  for (const zone of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]) {
    const res = await page.evaluate((z) => {
      const g = window.helarrow;
      g.renderer.setAnimationLoop(null);
      g.startGame('campaign', z);
      const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
      step(30);
      const s = g.siege.sites[0];
      g.player.pos.set(s.pos.x + 2, s.pos.y, s.pos.z + 2);
      g.siege.plant(0);
      step(400);
      g.render();
      return { zone: g.zone.name, enemies: g.enemies.enemies.size, phase: g.siege.phase };
    }, zone);
    if (shots) await page.screenshot({ path: `${shots}/zone-${zone}.png` });
    if (res.enemies > 0 && res.phase === 'siege') ok(`zone ${res.zone}: siege running with ${res.enemies} Yakshas`);
    else fail(`zone ${zone}: ${JSON.stringify(res)}`);
  }
  if (errors.length) fail(`page errors:\n${errors.join('\n')}`);
  else ok('no page errors');

  // 3. The optional WebGPU renderer (F48): its node materials and TSL ink pass, on WebGPURenderer's WebGL2 backend.
  const gp = await browser.newPage({ viewport: { width: 960, height: 540 } });
  gp.setDefaultTimeout(180000);
  const gerr = [];
  gp.on('pageerror', (e) => gerr.push(e.message));
  gp.on('console', (m) => { if (m.type() === 'error') gerr.push(m.text()); });
  await gp.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false })); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await gp.goto('http://localhost:5199/?syncload&renderer=webgpu-gl');
  await gp.waitForFunction(() => window.helarrow !== undefined);
  const gres = await gp.evaluate(async () => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    g.startGame('campaign', 4);
    g.cutscene.abort();
    for (let i = 0; i < 60; i++) { g.update(1 / 60); g.input.endFrame(); }
    g.render();
    await new Promise((r) => setTimeout(r, 300));
    g.render();
    return { gpu: g.gpu, renderer: g.renderer.constructor.name };
  });
  if (gres.gpu && !gerr.length) ok(`WebGPU renderer (WebGL2 backend) plays Yamato with no errors`);
  else fail(`WebGPU renderer: ${JSON.stringify(gres)} ${gerr.slice(0, 5).join(' | ')}`);
  await gp.close();

  // 4. Graphics card detection (K1–K2): a first launch picks the profile for the card (software GL here),
  // and the canvas stays at screen size while the scene renders smaller and is sharpened up.
  const dp = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  dp.setDefaultTimeout(180000);
  const derr = [];
  dp.on('pageerror', (e) => derr.push(e.message));
  await dp.addInitScript(() => { localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await dp.goto('http://localhost:5199/?syncload&gpudetect');
  await dp.waitForFunction(() => window.helarrow !== undefined);
  const dres = await dp.evaluate(() => {
    const g = window.helarrow;
    const c = g.renderer.domElement;
    return { quality: g.settings.quality, scale: g.settings.renderScale, cap: g.settings.frameCap, gpuName: g.settings.gpuName, canvas: c.width, css: c.clientWidth, target: g.post.target?.width ?? 0, saved: JSON.parse(localStorage.getItem('helarrow.settings.v1') ?? '{}').gpuName };
  });
  if (dres.quality === 'verylow' && dres.scale === 0.75 && dres.cap === 30 && dres.gpuName && dres.saved === dres.gpuName && dres.canvas >= dres.css && dres.target < dres.canvas && !derr.length) ok(`graphics card detected (${dres.gpuName}): very low profile, scene ${dres.target}px upscaled to a ${dres.canvas}px canvas`);
  else fail(`graphics card detection: ${JSON.stringify(dres)} ${derr.slice(0, 3).join(' | ')}`);
  await dp.close();

  // 5. Arrow cam (L3): a long headshot is ridden in slow motion and held on the impact.
  const ap = await browser.newPage({ viewport: { width: 960, height: 540 } });
  ap.setDefaultTimeout(180000);
  const aerr = [];
  ap.on('pageerror', (e) => aerr.push(e.message));
  await ap.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await ap.goto('http://localhost:5199/?syncload&nointro');
  await ap.waitForFunction(() => window.helarrow !== undefined);
  const ares = await ap.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('endless', 0);
    for (let k = 0; k < 4; k++) { g.cutscene.abort(); step(30); }
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    const p = g.player.pos;
    const e = g.enemies.spawn(0, p.x + 40, p.z, -1);
    step(80);
    g.enemies.stun(e.id, 9999);
    step(5);
    g.onFire({ origin: p.clone().setY(p.y + 1.5), aimPoint: e.headCenter().clone(), draw: 1, perfect: false, ink: 0 });
    const phases = [];
    let slow = 1, near = Infinity;
    for (let i = 0; i < 400; i++) {
      step(1);
      if (phases.at(-1) !== g.arrowCam.phase) phases.push(g.arrowCam.phase);
      if (g.arrowCam.phase === 'flight') {
        slow = Math.min(slow, g.arrowCam.timeScale());
        if (g.arrowCamShot) near = Math.min(near, g.cam.camera.position.distanceTo(g.arrowCamShot.pos));
      }
      if (i > 5 && !g.arrowCam.active) break;
    }
    return { phases, slow, near, dead: !e.alive };
  });
  if (ares.phases.join('>') === 'flight>impact>idle' && ares.slow < 0.7 && ares.near < 3 && !aerr.length) ok(`arrow cam rides a 40 m headshot (world at ${ares.slow.toFixed(2)}×, camera ${ares.near.toFixed(1)} m behind the arrow) and holds on the hit${ares.dead ? ' and the kill' : ''}`);
  else fail(`arrow cam: ${JSON.stringify(ares)} ${aerr.slice(0, 3).join(' | ')}`);
  await ap.close();

  // 6. The narrated intro (V1): the Scribe reads every caption and the tagline from recorded takes, and shots wait for him.
  const np = await browser.newPage({ viewport: { width: 960, height: 540 } });
  np.setDefaultTimeout(240000);
  const nerr = [];
  np.on('pageerror', (e) => nerr.push(e.message));
  await np.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false })); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await np.goto('http://localhost:5199/?syncload');
  await np.waitForFunction(() => window.helarrow !== undefined);
  await np.waitForFunction(() => window.helarrow.voice.clips.seconds('en', 'v126f189e') !== null);
  const nres = await np.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    g.audio.init();
    const said = [];
    const take = g.voice.take.bind(g.voice);
    g.voice.take = (speaker, text, lang) => { const s = take(speaker, text, lang); said.push({ speaker, s, t: g.intro?.t ?? 0 }); return s; };
    // The live intro (the film's fallback, and what the film was made from): narrated by the Scribe.
    g.playIntroLive();
    let frames = 0, longest = 0;
    while (g.intro && frames < 60 * 120) {
      g.update(1 / 60);
      frames++;
      if (g.intro) longest = Math.max(longest, g.intro.t);
    }
    return { lines: said.length, voiced: said.filter((l) => l.speaker === 'The Scribe' && l.s > 0).length, longest, ended: !g.intro, playing: g.voice.clips.active };
  });
  if (nres.lines === 11 && nres.voiced === 11 && nres.longest > 8.5 && nres.ended && !nres.playing && !nerr.length) ok(`intro narrated: ${nres.voiced} takes by the Scribe, the last shot held to ${nres.longest.toFixed(1)} s for the tagline`);
  else fail(`intro narration: ${JSON.stringify(nres)} ${nerr.slice(0, 3).join(' | ')}`);
  await np.close();

  // 7. The soundscape (A1): the land's ambience, the ground underfoot, and pause / down / reborn muffling.
  const sp = await browser.newPage({ viewport: { width: 960, height: 540 } });
  sp.setDefaultTimeout(180000);
  const serr = [];
  sp.on('pageerror', (e) => serr.push(e.message));
  await sp.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await sp.goto('http://localhost:5199/?syncload&nointro');
  await sp.waitForFunction(() => window.helarrow !== undefined);
  const sres = await sp.evaluate(async () => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    g.audio.init();
    // The recorded layer (P5) decodes and plays.
    await g.audio.samples.load();
    const counts = g.audio.samples.counts();
    const played = g.audio.samples.play('step', { gain: 0.1 });
    // The recorded effects (ElevenLabs) decode and play.
    await g.audio.el.load();
    const el = { loaded: g.audio.el.loaded, played: ['arrow_hit', 'bow_release', 'thunder_sigil', 'pet_lion'].every((n) => g.audio.el.play(n, { gain: 0.05 })) };
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 14);
    for (let k = 0; k < 4; k++) { g.cutscene.abort(); step(30); }
    step(60);
    const mix = g.audio.soundscape.current;
    const surface = g.audio.surface;
    const muffle = () => Math.round(g.audio.muffle.frequency.value);
    g.audio.pause(true);
    const pausedTarget = g.audio.muffleState.paused;
    g.audio.pause(false);
    g.player.downed = true;
    step(2);
    const downed = g.audio.muffleState.downed;
    g.player.downed = false;
    step(2);
    return { surf: mix?.surf ?? 0, surface, pausedTarget, downed, reborn: !g.audio.muffleState.downed, muffle: muffle(), counts, played, birdLoop: g.audio.birdLoop, el, track: g.audio.tracks.want, bed: Object.keys(g.audio.el.beds ? Object.fromEntries(g.audio.el.beds) : {}) };
  });
  if (sres.surf > 0 && sres.surface && sres.pausedTarget && sres.downed && sres.reborn && !serr.length) ok(`soundscape: the Southern Shore's surf (${sres.surf.toFixed(2)}), ${sres.surface} underfoot, paused / down / reborn muffling`);
  else fail(`soundscape: ${JSON.stringify(sres)} ${serr.slice(0, 3).join(' | ')}`);
  if (sres.counts.step === 8 && sres.counts.impact === 1 && sres.counts.birds === 1 && sres.played && sres.birdLoop) ok(`recorded sounds: ${Object.entries(sres.counts).filter(([, n]) => n).map(([k, n]) => `${k}×${n}`).join(', ')} decoded; steps play, birdsong loops by day`);
  else fail(`recorded sounds: ${JSON.stringify(sres)}`);
  if (sres.el.loaded === 69 && sres.el.played && /^(zone_14|cue_story)$/.test(sres.track ?? '') && sres.bed.includes('amb_coast')) ok(`recorded score and effects: ${sres.el.loaded} effects decoded and playing, the Southern Shore asks for a recorded track (${sres.track}: its own, or the story's while a cutscene runs) and the coast bed`);
  else fail(`recorded score and effects: ${JSON.stringify({ el: sres.el, track: sres.track, bed: sres.bed })}`);
  await sp.close();

  // 8. Squad tactics (D1): a Yaksha warband spreads round the player instead of queueing in front.
  const qp = await browser.newPage({ viewport: { width: 960, height: 540 } });
  qp.setDefaultTimeout(180000);
  const qerr = [];
  qp.on('pageerror', (e) => qerr.push(e.message));
  await qp.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await qp.goto('http://localhost:5199/?syncload&nointro');
  await qp.waitForFunction(() => window.helarrow !== undefined);
  const qres = await qp.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('endless', 1);
    for (let k = 0; k < 4; k++) { g.cutscene.abort(); step(30); }
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    const p = g.player.pos;
    const squad = [];
    for (let i = 0; i < 6; i++) squad.push(g.enemies.spawn(0, p.x + (i - 2.5) * 1.5, p.z + 22, -1));
    let slots = 0, spread = 0, clipLoco = 0, looked = false;
    for (let f = 0; f < 480; f++) {
      g.player.iFrames = 99;
      g.player.health = g.player.maxHealth;
      step(1);
      slots = Math.max(slots, squad.filter((e) => e.squadSlot).length);
      clipLoco = Math.max(clipLoco, squad.filter((e) => e.model.rig.clipState === 'loco' && e.model.rig.clipWeight > 0.5).length);
      looked ||= !!g.player.lookTarget;
      const b = squad.filter((e) => e.alive).map((e) => Math.atan2(e.pos.x - p.x, e.pos.z - p.z));
      if (b.length) {
        let lo = Infinity, hi = -Infinity;
        for (const a of b) { lo = Math.min(lo, a); hi = Math.max(hi, a); }
        spread = Math.max(spread, hi - lo);
      }
    }
    const hero = g.player.model.rig.clipWeight;
    // A banished Yaksha falls on a death clip (or the old topple, for a third of them).
    // Deaths vary (P2): authored clips, crumples and topples; a headshot snaps the head back.
    // Armour soaks some of each blow: keep striking (the first by headshot) until each one falls.
    squad.filter((e) => e.alive).forEach((e, i) => { for (let k = 0; k < 8 && e.alive; k++) g.damageEnemy(e.id, Math.ceil(e.hp) + 1, 0, i === 0, new p.constructor(0, 0, 1)); });
    step(20);
    const deaths = squad.filter((e) => e.model.rig.clipState === 'death').length;
    const kinds = [...new Set(squad.map((e) => e.deathKind))].sort();
    // First person: a steady eye while walking, no carried bow in view, the head never turned away.
    g.settings.firstPerson = true;
    g.applySettings();
    const P = g.input.constructor.prototype;
    g.input.move = () => ({ x: 0, y: 1 });
    const rel = [];
    for (let f = 0; f < 120; f++) { step(1); if (f > 30) rel.push(g.cam.camera.position.y - g.player.pos.y); }
    g.input.move = P.move;
    const fp = { bob: Math.max(...rel) - Math.min(...rel), bowHidden: !g.player.model.rig.socketL.visible || g.player.weapon !== 'bow', on: g.player.model.isFirstPerson };
    g.settings.firstPerson = false;
    g.applySettings();
    step(2);
    fp.restored = g.player.model.rig.socketL.visible === (g.player.weapon === 'bow');
    return { slots, spread, clipLoco, looked, hero, deaths, kinds, fp };
  });
  if (qres.slots >= 2 && qres.spread > 2 && !qerr.length) ok(`squad tactics: ${qres.slots} Yakshas took flanking slots, the warband spread ${qres.spread.toFixed(1)} rad round the player`);
  else fail(`squad tactics: ${JSON.stringify(qres)} ${qerr.slice(0, 3).join(' | ')}`);
  // 12. Authored clips (P1), checked on the same fight.
  if (qres.clipLoco >= 3 && qres.hero > 0.5 && qres.looked && qres.deaths >= 1 && qres.kinds.includes('snap') && qres.kinds.length >= 3) ok(`authored clips: ${qres.clipLoco} Yakshas and the hero move on baked clips, the hero's head turns to them, ${qres.deaths} fell on a death clip (deaths: ${qres.kinds.join(', ')})`);
  else fail(`authored clips: ${JSON.stringify(qres)}`);
  if (qres.fp.on && qres.fp.bob < 0.06 && qres.fp.bowHidden && qres.fp.restored) ok(`first person: the eye bobs ${(qres.fp.bob * 100).toFixed(1)} cm while walking, the carried bow is out of view and comes back in third person`);
  else fail(`first person: ${JSON.stringify(qres.fp)}`);
  await qp.close();

  // 9. Warden set piece (D2): the arena turns at each phase, the Warden kneels, and a headshot finishes it.
  const bp = await browser.newPage({ viewport: { width: 960, height: 540 } });
  bp.setDefaultTimeout(180000);
  const berr = [];
  bp.on('pageerror', (e) => berr.push(e.message));
  await bp.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await bp.goto('http://localhost:5199/?syncload&nointro');
  await bp.waitForFunction(() => window.helarrow !== undefined);
  const bres = await bp.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.player.iFrames = 99; g.player.health = g.player.maxHealth; g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('endless', 0);
    for (let k = 0; k < 4; k++) { g.cutscene.abort(); step(30); }
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    const p = g.player.pos;
    const w = g.enemies.spawn(3, p.x, p.z + 20, -1);
    step(90);
    const em = g.enemies;
    const front = new p.constructor(0, 0, -1);
    const out = { phases: [], kneel: false, glance: false, finished: false, ring: false, hazards: 0 };
    // Wear it down with body shots into phase three; each phase waits out the roar.
    for (let i = 0; i < 400 && w.alive && !em.boss?.finishT; i++) {
      em.applyDamage(w.id, 120, 0, false, front, 'local');
      step(4);
      if (em.boss && !out.phases.includes(em.boss.phase)) out.phases.push(em.boss.phase);
      out.hazards = Math.max(out.hazards, em.hazards.list.length);
      if (em.hazards.list.some((h) => h.kind === 'bring')) out.ring = true;
    }
    out.kneel = !!em.boss && em.boss.finishT > 0;
    const hp = w.hp;
    em.applyDamage(w.id, 500, 1, false, front, 'local');
    out.glance = w.hp === hp && w.alive;
    em.applyDamage(w.id, 10, 0, true, front, 'local');
    out.finished = !w.alive;
    step(10);
    return out;
  });
  if (bres.phases.includes(3) && bres.ring && bres.kneel && bres.glance && bres.finished && !berr.length) ok(`Warden set piece: phases ${bres.phases.join('→')}, the arena turned (fire ring, ${bres.hazards} hazards), it knelt, shrugged off a body shot and fell to a headshot`);
  else fail(`Warden set piece: ${JSON.stringify(bres)} ${berr.slice(0, 3).join(' | ')}`);
  await bp.close();

  // 10. Trick shots (D3): an arrow glances off a wall, and a strong headshot pins a Yakka to the wall behind it.
  const tp = await browser.newPage({ viewport: { width: 960, height: 540 } });
  tp.setDefaultTimeout(180000);
  const terr = [];
  tp.on('pageerror', (e) => terr.push(e.message));
  await tp.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await tp.goto('http://localhost:5199/?syncload&nointro');
  await tp.waitForFunction(() => window.helarrow !== undefined);
  const tres = await tp.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.player.iFrames = 99; g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('endless', 0);
    for (let k = 0; k < 4; k++) { g.cutscene.abort(); step(30); }
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    const p = g.player.pos.clone();
    const ground = (x, z) => g.world.heightAt(x, z);
    const V = p.constructor;
    // A wall along the line of fire, to glance off.
    g.world.colliders.add({ kind: 'box', x: p.x + 6, z: p.z + 16, hx: 0.5, hz: 6, yaw: 0, y0: ground(p.x + 6, p.z + 16) - 1, y1: ground(p.x + 6, p.z + 16) + 6 });
    let bounced = 0;
    const prev = g.arrows.constructor.onRicochet;
    g.arrows.constructor.onRicochet = (q, l) => { bounced++; prev(q, l); };
    const o = new V(p.x, p.y + 1.5, p.z);
    g.arrows.fire(o, new V(0.34, 0.02, 1).normalize().multiplyScalar(80), 0, 1, false, true);
    step(90);
    // A wall right behind a Yakka.
    g.world.colliders.add({ kind: 'box', x: p.x - 10, z: p.z + 13.6, hx: 4, hz: 0.4, yaw: 0, y0: ground(p.x - 10, p.z + 13.6) - 1, y1: ground(p.x - 10, p.z + 13.6) + 6 });
    const e = g.enemies.spawn(0, p.x - 10, p.z + 12.2, -1);
    step(80);
    g.enemies.stun(e.id, 9999);
    step(2);
    g.onFire({ origin: o.clone(), aimPoint: e.headCenter().clone(), draw: 1, perfect: true, ink: 0 });
    step(60);
    return { bounced, pinned: e.pinned, dead: !e.alive, pins: g.profile.get('pin'), ricochets: g.profile.get('ricochet') };
  });
  if (tres.bounced >= 1 && tres.pinned && tres.dead && !terr.length) ok(`trick shots: an arrow glanced off the wall, and a full-draw headshot pinned a Yakka to the wall behind it`);
  else fail(`trick shots: ${JSON.stringify(tres)} ${terr.slice(0, 3).join(' | ')}`);
  await tp.close();

  // 11. Tales (D5): every tale's places are on dry, open ground; one tale plays from the giver to its ending.
  const lp = await browser.newPage({ viewport: { width: 960, height: 540 } });
  lp.setDefaultTimeout(240000);
  const lerr = [];
  lp.on('pageerror', (e) => lerr.push(e.message));
  await lp.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); localStorage.removeItem('helarrow.tales.v1'); });
  await lp.goto('http://localhost:5199/?syncload&nointro');
  await lp.waitForFunction(() => window.helarrow !== undefined);
  const lres = await lp.evaluate(async () => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const { TALES } = await import('/shared/tales.ts');
    const step = (n) => { for (let i = 0; i < n; i++) { g.player.iFrames = 99; g.player.health = g.player.maxHealth; g.update(1 / 60); g.input.endFrame(); if (g.cutscene.active) g.cutscene.abort(); if (g.choicePanel?.open) g.choicePanel.pick(0); } };
    const bad = [];
    for (const tale of TALES) {
      g.startGame('campaign', tale.zone);
      step(10);
      const pts = [...tale.cast.map((c) => [c.name, c.at]), ...tale.steps.filter((s) => 'at' in s.goal).map((s) => [s.objective, s.goal.at])];
      for (const [what, [x, z]] of pts) {
        const y = g.world.groundAt(x, z, 999);
        if (g.world.waterAt(x, z) !== null) bad.push(`${tale.id}: ${what} in water`);
        else if (g.world.colliders.pointInside(new g.player.pos.constructor(x, y + 1, z))) bad.push(`${tale.id}: ${what} inside a wall`);
      }
    }
    // Play “Two Wells” through.
    const tale = TALES.find((t) => t.id === 'two-wells');
    g.startGame('campaign', tale.zone);
    step(20);
    const go = (x, z) => { g.player.pos.set(x, g.world.groundAt(x, z, 999), z); step(3); };
    const press = () => { g.input.pressed = (a) => a === 'interact'; step(1); g.input.pressed = g.input.constructor.prototype.pressed; step(1); };
    const marks = g.mapMarkers().filter((m) => m.label?.includes('Davron')).length;
    go(tale.cast[0].at[0] + 1, tale.cast[0].at[1]);
    press(); press();
    const started = g.tales.state('two-wells')?.step === 0;
    go(tale.cast[1].at[0] + 1, tale.cast[1].at[1]);
    press();
    const g2 = tale.steps[1].goal.at;
    go(g2[0], g2[1]);
    step(5);
    const a = tale.steps[2].goal.at;
    go(a[0], a[1]);
    step(10);
    for (let k = 0; k < 30 && g.tales.state('two-wells').step === 2; k++) {
      for (const e of [...g.enemies.enemies.values()]) if (e.alive) g.damageEnemy(e.id, 1e6, 9, false, new g.player.pos.constructor(0, 0, 1));
      step(30);
    }
    step(700);
    return { bad, marks, started, final: g.tales.state('two-wells'), told: g.tales.told().map((x) => x.id) };
  });
  if (!lres.bad.length && lres.marks >= 1 && lres.started && lres.told.includes('two-wells') && lres.final?.ending && !lerr.length) ok(`tales: every tale's places are clear; “Two Wells” played from the giver to its ending (${lres.final.ending})`);
  else fail(`tales: ${JSON.stringify(lres)} ${lerr.slice(0, 3).join(' | ')}`);
  await lp.close();

  // 15. Long life (L1–L3): the Events screen, the New Game+ remix and Ink Unbound, and the featured photos.
  const lpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  lpg.setDefaultTimeout(180000);
  const llerr = [];
  lpg.on('pageerror', (e) => llerr.push(e.message));
  await lpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await lpg.goto('http://localhost:5199/?syncload&nointro');
  await lpg.waitForFunction(() => window.helarrow !== undefined);
  const llres = await lpg.evaluate(async () => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('endless', 0);
    for (let k = 0; k < 4; k++) { g.cutscene.abort(); step(30); }
    // Events screen.
    g.openEvents();
    const events = { open: !!document.querySelector('.events-panel'), upcoming: document.querySelectorAll('.event-next li').length + document.querySelectorAll('.event-card').length };
    g.resume();
    step(5);
    // New Game+ remix: some grunts come as other kinds, from nearby spots.
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    const EM = g.enemies.constructor;
    EM.ngPlus = 2;
    const p = g.player.pos;
    const kinds = new Set();
    let moved = 0, spawned = 0;
    for (let i = 0; i < 24; i++) {
      const x = p.x + 30 + (i % 6) * 6, z = p.z + 20 + Math.floor(i / 6) * 6;
      const e = g.enemies.spawn(0, x, z, -1);
      kinds.add(e.kind);
      if (Math.hypot(e.pos.x - x, e.pos.z - z) > 0.5) moved++;
    }
    spawned = g.enemies.enemies.size;
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    // Ink Unbound: a Warden's fourth phase spills two echoes and its weak point moves.
    const w = g.enemies.spawn(3, p.x + 20, p.z + 20, -1);
    step(60);
    const before = g.enemies.enemies.size;
    w.hp = w.maxHp * 0.2;
    step(200);
    const phase = g.enemies.boss?.phase ?? 0;
    const echoes = g.enemies.enemies.size - before;
    const wp1 = g.enemies.boss?.weakPoint;
    step(60 * 6);
    const wp2 = g.enemies.boss?.weakPoint;
    EM.ngPlus = 0;
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    // Featured photos (no server in this test: the gallery says it is offline).
    g.enterPhoto();
    step(5);
    await g.showFeatured();
    const gallery = !!document.querySelector('.photo-gallery');
    document.querySelector('.photo-gallery')?.remove();
    g.exitPhoto();
    return { events, kinds: [...kinds], moved, spawned, phase, echoes, wp1, wp2, gallery };
  });
  if (llres.events.open && llres.events.upcoming >= 1 && llres.kinds.length >= 2 && llres.moved >= 4 && llres.spawned > 24 && llres.phase === 4 && llres.echoes >= 2 && llres.wp1 !== llres.wp2 && llres.gallery && !llerr.length) ok(`long life: the Events screen lists ${llres.events.upcoming} events; NG+2 remixed the horde (kinds ${llres.kinds.join('/')}, ${llres.moved} moved, ${llres.spawned - 24} escorts); a Warden reached phase IV with ${llres.echoes} echoes and its weak point moved (${llres.wp1} → ${llres.wp2}); the featured gallery opens`);
  else fail(`long life: ${JSON.stringify(llres)} ${llerr.slice(0, 3).join(' | ')}`);
  await lpg.close();

  // 16. The Living World (R1): switch the look live; the shaders build, the ground takes its colours, the ink post gives way.
  const wpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  wpg.setDefaultTimeout(180000);
  const wlerr = [];
  wpg.on('pageerror', (e) => wlerr.push(e.message));
  wpg.on('console', (m) => { if (m.type() === 'error') wlerr.push(m.text()); });
  await wpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await wpg.goto('http://localhost:5199/?syncload&nointro');
  await wpg.waitForFunction(() => window.helarrow !== undefined);
  const wlres = await wpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 1);
    step(30);
    if (g.cutscene?.active) g.cutscene.abort();
    const read = () => {
      g.render();
      const u = g.post.material.uniforms;
      // The ground: a row of points across the lower screen, either side of the archer (who stands in the middle).
      const gl = g.renderer.getContext();
      const px = new Uint8Array(4), sum = [0, 0, 0];
      const xs = [0.1, 0.2, 0.3, 0.7, 0.8, 0.9], ys = [0.12, 0.2];
      for (const fx of xs) for (const fy of ys) {
        gl.readPixels(Math.floor(gl.drawingBufferWidth * fx), Math.floor(gl.drawingBufferHeight * fy), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
        for (let k = 0; k < 3; k++) sum[k] += px[k];
      }
      const n = xs.length * ys.length;
      return { lines: +u.uLineStrength.value.toFixed(2), tone: u.uTone?.value ?? -1, sky: u.uRealSky?.value ?? -1, px: sum.map((v) => Math.round(v / n)) };
    };
    const out = {};
    for (const look of ['ink', 'painted', 'realistic']) {
      g.settings.worldLook = look;
      g.applySettings();
      step(3);
      out[look] = read();
    }
    g.settings.worldLook = 'ink';
    g.applySettings();
    step(2);
    out.back = read();
    return out;
  });
  const green = (p) => p[1] > p[0] && p[1] > p[2];
  if (wlres.ink.lines > 0 && wlres.realistic.lines === 0 && wlres.realistic.tone === 1 && wlres.realistic.sky === 1 && wlres.painted.tone > 0 && wlres.back.tone === 0 && green(wlres.realistic.px) && !wlerr.length) ok(`living world: ink → painted → realistic → ink live; realistic drops the ink lines, tone-maps and turns the ground green (${wlres.realistic.px.join(',')} vs ink ${wlres.ink.px.join(',')})`);
  else fail(`living world: ${JSON.stringify(wlres)} ${wlerr.slice(0, 3).join(' | ')}`);
  await wpg.close();

  // 17. Steam game recording markers (W6): with a desktop bridge, the timeline follows menus → playing and marks the big moments.
  const tpg = await browser.newPage({ viewport: { width: 640, height: 360 } });
  tpg.setDefaultTimeout(180000);
  const tlerr = [];
  tpg.on('pageerror', (e) => tlerr.push(e.message));
  await tpg.addInitScript(() => {
    localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false }));
    localStorage.setItem('helarrow.tutorialDone.v1', '1');
    localStorage.setItem('helarrow.introSeen.v1', '1');
    window.__timeline = [];
    // A desktop shell without Steam features, except the timeline.
    window.helarrowNative = {
      platform: 'desktop',
      steam: async () => false, steamName: async () => '', unlockAchievement: async () => false, setPresence: async () => {},
      toggleFullscreen: async () => {}, quit: async () => {},
      timeline: (r) => window.__timeline.push(r),
    };
  });
  await tpg.goto('http://localhost:5199/?syncload&nointro');
  await tpg.waitForFunction(() => window.helarrow !== undefined);
  const tlres = await tpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    step(5);
    g.startGame('campaign', 1);
    step(30);
    if (g.cutscene?.active) g.cutscene.abort();
    step(5);
    g.profile.add('banner');
    g.profile.add('banner');
    g.profile.add('warden');
    step(2);
    const t = window.__timeline;
    return {
      modes: t.filter((r) => r.kind === 'mode').map((r) => r.mode),
      state: t.filter((r) => r.kind === 'state').map((r) => r.text).pop() ?? '',
      events: t.filter((r) => r.kind === 'event').map((r) => `${r.icon}:${r.title}`),
    };
  });
  const tlOk = tlres.modes[0] === 'menus' && tlres.modes.includes('playing') && /Lanka/.test(tlres.state)
    && tlres.events.filter((e) => e.endsWith('Banner reclaimed')).length === 1 && tlres.events.includes('steam_crown:Warden defeated') && !tlerr.length;
  if (tlOk) ok(`steam timeline: modes ${tlres.modes.join(' → ')}, “${tlres.state}”, markers ${tlres.events.join(', ')}`);
  else fail(`steam timeline: ${JSON.stringify(tlres)} ${tlerr.slice(0, 3).join(' | ')}`);
  await tpg.close();

  // 18. Living World characters (R3) and the rules (R4): realistic skin and hair shaders build; Immersive hides the minimap and markers, hurts more and stops regeneration.
  const rpg = await browser.newPage({ viewport: { width: 640, height: 360 } });
  rpg.setDefaultTimeout(180000);
  const rerr = [];
  rpg.on('pageerror', (e) => rerr.push(e.message));
  rpg.on('console', (m) => { if (m.type() === 'error') rerr.push(m.text()); });
  await rpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await rpg.goto('http://localhost:5199/?syncload&nointro');
  await rpg.waitForFunction(() => window.helarrow !== undefined);
  const rres = await rpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 1);
    step(30);
    if (g.cutscene?.active) g.cutscene.abort();
    g.settings.worldLook = 'realistic';
    g.applySettings();
    step(2);
    g.render();
    const programs = g.renderer.info.programs?.map((p) => p.cacheKey ?? p.name ?? '').join(' ') ?? '';
    const surfaces = ['char-rim-1', 'char-rim-2', 'char-rim-3'].filter((k) => programs.includes(k));
    const hurt = (rules) => {
      g.settings.rules = rules;
      g.applySettings();
      g.player.health = g.player.maxHealth;
      g.player.iFrames = 0;
      g.damagePlayer?.(g.localId, 10, g.player.pos.clone());
      const taken = Math.round(g.player.maxHealth - g.player.health);
      return { taken, minimap: g.hud.minimap.root.style.display !== 'none', regen: g.player.regenRate, fall: g.player.fallScale };
    };
    const classic = hurt('classic');
    const immersive = hurt('immersive');
    const story = hurt('story');
    // R5: photo mode can shoot in another look; the player's own comes back on leaving.
    g.settings.rules = 'classic';
    g.settings.worldLook = 'ink';
    g.applySettings();
    g.enterPhoto();
    step(2);
    const photoSel = [...document.querySelectorAll('.photo-panel select')].find((s) => [...s.options].some((o) => o.value === 'realistic'));
    if (photoSel) { photoSel.value = 'realistic'; photoSel.dispatchEvent(new Event('change')); }
    const inPhoto = g.settings.worldLook;
    g.exitPhoto();
    step(2);
    const photo = { inPhoto, after: g.settings.worldLook, found: !!photoSel };
    g.settings.worldLook = 'ink';
    g.applySettings();
    return { surfaces, classic, immersive, story, photo };
  });
  const r4ok = rres.immersive.minimap === false && rres.classic.minimap && rres.immersive.regen === 0 && rres.story.regen > 1 && rres.immersive.fall > rres.classic.fall
    && (rres.classic.taken === 0 || (rres.immersive.taken > rres.classic.taken && rres.story.taken < rres.classic.taken));
  const r5ok = rres.photo.found && rres.photo.inPhoto === 'realistic' && rres.photo.after === 'ink';
  if (rres.surfaces.length >= 2 && r4ok && r5ok && !rerr.length) ok(`characters and rules: realistic surfaces ${rres.surfaces.join(', ')}; damage taken story/classic/immersive ${rres.story.taken}/${rres.classic.taken}/${rres.immersive.taken}, immersive hides the minimap and stops regeneration; photo mode shot in realistic and gave back ink`);
  else fail(`characters and rules: ${JSON.stringify(rres)} ${rerr.slice(0, 3).join(' | ')}`);
  await rpg.close();

  // 19. Roadside camps (X1): a band of faction humans comes out near its camp, carries its code to co-op
  // clients, and scattering it pays out and leaves the camp cold.
  const cpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  cpg.setDefaultTimeout(180000);
  const cerr = [];
  cpg.on('pageerror', (e) => cerr.push(e.message));
  await cpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await cpg.goto('http://localhost:5199/?syncload&nointro');
  await cpg.waitForFunction(() => window.helarrow !== undefined);
  const cres = await cpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 18);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.unlocked = () => true;
    g.sinceStart = 999;
    const spot = g.warbands.spots[0];
    g.player.pos.set(spot.x + 25, g.world.heightAt(spot.x + 25, spot.z + 25) + 0.1, spot.z + 25);
    step(20);
    const members = g.warbands.members;
    const rows = g.enemies.snapshot().filter((r) => members.some((e) => e.id === r[0]));
    const coded = rows.filter((r) => (r[11] ?? 0) > 0).length;
    const shards0 = g.inventory.shards;
    for (const e of members) g.enemies.applyDamage(e.id, 99999, 0, true, new g.player.pos.constructor(0, 0, 1), g.localId);
    step(5);
    const blue = g.warbands.markers().filter((m) => m.kind === 'camp-blue').length;
    return { faction: spot.faction, n: members.length, human: members.filter((e) => e.isHuman).length, coded, paid: g.inventory.shards - shards0, blue, left: g.warbands.members.length };
  });
  if (cres.n >= 3 && cres.human === cres.n && cres.coded === cres.n && cres.paid > 0 && cres.blue >= 1 && cres.left === 0 && !cerr.length) ok(`roadside camps: ${cres.n} ${cres.faction} came out as people, each with its code for co-op; scattering them paid ${cres.paid} ◆ and left the camp cold`);
  else fail(`roadside camps: ${JSON.stringify(cres)} ${cerr.slice(0, 3).join(' | ')}`);
  await cpg.close();

  // 20. Fighting roles (X2): a shield turns a blow from the front, a rider is unhorsed when badly hurt,
  // a scout's hound is a dog, and a fire pot leaves burning ground.
  const fpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  fpg.setDefaultTimeout(180000);
  const ferr = [];
  fpg.on('pageerror', (e) => ferr.push(e.message));
  await fpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await fpg.goto('http://localhost:5199/?syncload&nointro');
  await fpg.waitForFunction(() => window.helarrow !== undefined);
  const fres = await fpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 18);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    const V = g.player.pos.constructor;
    const p = g.player.pos;
    const make = (kind, role, f, dx) => {
      const e = g.enemies.spawn(kind, p.x + dx, p.z + 10, -1, -1);
      g.enemies.makeHuman(e, f, role);
      return e;
    };
    const sh = make(0, 'shield', 'mercs', -4), rd = make(0, 'rider', 'mercs', -2), hd = make(0, 'hound', 'poachers', 2), fr = make(2, 'fire', 'poachers', 4);
    step(70);
    sh.yaw = Math.PI;
    const h0 = sh.hp;
    g.enemies.applyDamage(sh.id, 40, 0, false, new V(0, 0, 1), g.localId);
    const front = h0 - sh.hp, h1 = sh.hp;
    g.enemies.applyDamage(sh.id, 40, 0, false, new V(0, 0, -1), g.localId);
    const back = h1 - sh.hp;
    const mounted = rd.mounted;
    rd.hp = rd.maxHp * 0.4;
    step(2);
    let fires = 0;
    fr.cooldown = 0;
    for (let i = 0; i < 600 && !fires; i++) { step(1); fires = g.enemies.fires.length; }
    return { front, back, mounted, unhorsed: !rd.mounted && rd.dismounted, hound: hd.isHuman && hd.role === 'hound', fires };
  });
  if (fres.front < fres.back * 0.5 && fres.mounted && fres.unhorsed && fres.hound && fres.fires > 0 && !ferr.length) ok(`fighting roles: a shield took ${fres.front.toFixed(0)} from the front against ${fres.back.toFixed(0)} from behind, a rider was unhorsed, a scout's hound ran as a dog and a fire pot set the ground alight`);
  else fail(`fighting roles: ${JSON.stringify(fres)} ${ferr.slice(0, 3).join(' | ')}`);
  await fpg.close();

  // 21. Human behaviour (X3): with their captain dead a band's nerve breaks; a kneeling prisoner hands over
  // its purse, a camp and its cloak, then runs and is gone; the cloak hides you from its kind; torches after dark.
  const mpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  mpg.setDefaultTimeout(180000);
  const merr = [];
  mpg.on('pageerror', (e) => merr.push(e.message));
  await mpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await mpg.goto('http://localhost:5199/?syncload&nointro');
  await mpg.waitForFunction(() => window.helarrow !== undefined);
  const mres = await mpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 13);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    const V = g.player.pos.constructor;
    const p = g.player.pos;
    const band = ['captain', 'blade', 'blade', 'blade', 'spear', 'archer'].map((role, i) => {
      const e = g.enemies.spawn(role === 'captain' ? 1 : role === 'archer' ? 2 : 0, p.x - 5 + i * 2, p.z + 12, -1, -1);
      g.enemies.makeHuman(e, 'bandits', role);
      return e;
    });
    step(70);
    for (const e of band.slice(0, 3)) g.enemies.applyDamage(e.id, 99999, 0, true, new V(0, 0, 1), g.localId);
    step(2);
    const rest = band.slice(3);
    const broke = rest.filter((e) => e.state === 10 || e.routed).length;
    let k = rest.find((e) => e.state === 10 && e.alive);
    if (!k) { k = rest.find((e) => e.alive && !e.routed) ?? rest[0]; g.enemies.yieldUp(k); }
    g.player.pos.set(k.pos.x + 1, k.pos.y, k.pos.z + 1);
    const shards0 = g.inventory.shards;
    const prompt = g.captives.interact(false, 'E') ?? '';
    // E questions the nearest kneeling prisoner, which can be the one kneeling beside k: follow whoever was questioned.
    const ranBefore = new Set(rest.filter((e) => e.routed).map((e) => e.id));
    g.captives.interact(true, 'E');
    const asked = rest.find((e) => e.routed && !ranBefore.has(e.id)) ?? k;
    const paid = g.inventory.shards - shards0, waypoint = !!g.waypoint, cloak = g.captives.disguisedAs;
    let gone = false;
    for (let i = 0; i < 1800 && !gone; i++) { step(1); gone = !g.enemies.enemies.has(asked.id); }
    // The cloak: a bandit sentry 15 m off, facing you, notices far more slowly.
    const notice = (disguised) => {
      const s = g.enemies.spawn(0, g.player.pos.x, g.player.pos.z + 15, -1, -1);
      g.enemies.makeHuman(s, 'bandits', 'blade');
      g.enemies.makeSentry(s);
      step(70);
      s.yaw = Math.PI;
      s.alert = 0;
      if (!disguised) g.captives.clear();
      for (let i = 0; i < 30; i++) { s.yaw = Math.PI; step(1); }
      const a = s.alert + (s.aware ? 1 : 0);
      g.enemies.despawn(s.id);
      return a;
    };
    const withCloak = cloak ? notice(true) : 1, without = notice(false);
    // A torch after dark.
    const tb = g.enemies.spawn(0, g.player.pos.x + 20, g.player.pos.z + 20, -1, -1);
    g.enemies.makeHuman(tb, 'bandits', 'blade');
    for (let i = 0; i < 70; i++) { g.bossDark = 0.9; step(1); }
    let torch = false;
    tb.human?.rig.handL.traverse((o) => { if (o.geometry?.type === 'ConeGeometry' && o.visible) torch = true; });
    return { broke, prompt, paid, waypoint, cloak, gone, withCloak: +withCloak.toFixed(3), without: +without.toFixed(3), torch };
  });
  if (mres.broke >= 2 && mres.prompt.includes('Question') && mres.paid > 0 && mres.waypoint && mres.cloak === 'bandits' && mres.gone && mres.withCloak < mres.without && mres.torch && !merr.length) ok(`human behaviour: with their captain down ${mres.broke} of 3 broke; a prisoner paid ${mres.paid} ◆, gave up a camp and its cloak, then ran and was gone; cloaked you were noticed ${mres.withCloak} against ${mres.without}; torches after dark`);
  else fail(`human behaviour: ${JSON.stringify(mres)} ${merr.slice(0, 3).join(' | ')}`);
  await mpg.close();

  // 22. Forts (X4): the garrison and its warlord come out, fire ink burns the gate open, the warlord calls the
  // guard and then rages, and beating them all takes the fort (blue on the map, a place to travel to).
  const opg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  opg.setDefaultTimeout(180000);
  const oerr = [];
  opg.on('pageerror', (e) => oerr.push(e.message));
  await opg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await opg.goto('http://localhost:5199/?syncload&nointro');
  await opg.waitForFunction(() => window.helarrow !== undefined);
  const ores = await opg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 18);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.unlocked = () => true;
    g.sinceStart = 999;
    const V = g.player.pos.constructor;
    const f = g.forts.position;
    g.player.pos.set(f.x + 40, g.world.heightAt(f.x + 40, f.z + 40) + 0.1, f.z + 40);
    step(30);
    const members = g.forts.members.length, lord = !!g.forts.warlord;
    const yaw = g.forts.gateYaw;
    g.forts.onImpact(new V(f.x + Math.sin(yaw) * 15, f.y + 1, f.z + Math.cos(yaw) * 15), 1);
    const shut = !g.forts.gateOpen;
    step(260);
    const opened = g.forts.gateOpen;
    const L = g.forts.warlord, n0 = g.forts.members.length;
    g.enemies.applyDamage(L.id, L.maxHp * 0.4, 0, true, new V(0, 0, 1), g.localId);
    step(2);
    const called = g.forts.members.length - n0;
    g.enemies.applyDamage(L.id, L.maxHp * 0.3, 0, true, new V(0, 0, 1), g.localId);
    step(2);
    const raging = L.dmgMul > 1;
    const shards0 = g.inventory.shards;
    for (let k = 0; k < 4; k++) {
      for (const e of [...g.forts.members, g.forts.warlord].filter(Boolean)) if (e.alive) g.enemies.applyDamage(e.id, 999999, 0, true, new V(0, 0, 1), g.localId);
      step(5);
    }
    step(10);
    return { members, lord, shut, opened, called, raging, taken: g.forts.taken, paid: g.inventory.shards - shards0, marker: g.forts.markers()[0]?.kind, travel: g.forts.travelPoints().length, camps: g.warbands.spots.every((s) => Math.hypot(s.x - f.x, s.z - f.z) > 90) };
  });
  if (ores.members >= 7 && ores.lord && ores.shut && ores.opened && ores.called === 3 && ores.raging && ores.taken && ores.paid >= 500 && ores.marker === 'camp-blue' && ores.travel === 1 && ores.camps && !oerr.length) ok(`forts: ${ores.members} defenders and a warlord came out; fire ink burnt the gate open; the warlord called ${ores.called} guards, then raged; the fort was taken for ${ores.paid} ◆ and became a place to travel to`);
  else fail(`forts: ${JSON.stringify(ores)} ${oerr.slice(0, 3).join(' | ')}`);
  await opg.close();

  // 22b. Leading a siege (X10): blow the war horn outside a held fort, the militia muster, a charge batters the gate
  // down, a volley lands on the garrison and shakes it, a second is still nocking, and walking away sends them home.
  const sgpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  sgpg.setDefaultTimeout(180000);
  const sgerr = [];
  sgpg.on('pageerror', (e) => sgerr.push(e.message));
  await sgpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await sgpg.goto('http://localhost:5199/?syncload&nointro');
  await sgpg.waitForFunction(() => window.helarrow !== undefined);
  const sgres = await sgpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 18);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.unlocked = () => true;
    g.sinceStart = 999;
    g.settings.allies = true;
    g.reputation.points[18] = 60;
    const r = g.forts.rally;
    g.player.pos.set(r.x, g.world.heightAt(r.x, r.z) + 0.1, r.z);
    step(30);
    g.input.press('KeyE');
    step(1);
    g.input.release('KeyE');
    step(1);
    const mustered = g.militia.states().length, order0 = g.militia.orders;
    step(360);
    g.militia.setOrder('charge');
    let battering = false;
    for (let i = 0; i < 2400 && !g.forts.gateOpen; i++) {
      step(1);
      if (g.militia.states().some((v) => v.battering)) battering = true;
    }
    const opened = g.forts.gateOpen;
    // The charge can win the whole fight before the gate falls: then a last defender stands in the gateway.
    let target = g.forts.members.find((e) => e.alive && !e.routed);
    if (!target) {
      const at = g.forts.gateSpot ?? g.forts.rally;
      const vs = g.militia.states();
      const mx = vs.reduce((t, v) => t + v.x, 0) / Math.max(1, vs.length), mz = vs.reduce((t, v) => t + v.z, 0) / Math.max(1, vs.length);
      // A few metres past the gate from where the militia stand.
      const dx = at.x - mx, dz = at.z - mz, dl = Math.hypot(dx, dz) || 1;
      target = g.enemies.spawn(0, at.x + (dx / dl) * 6, at.z + (dz / dl) * 6, -1, -1);
      g.enemies.makeHuman(target, 'bandits', 'blade');
      step(10);
    }
    const hp0 = target ? target.hp : 0;
    const first = target ? g.militia.volley(target.pos.clone()) : 'none';
    const second = target ? g.militia.volley(target.pos.clone()) : 'none';
    step(120);
    const hurt = target ? (!target.alive || target.hp < hp0) : false;
    const F = g.forts.position, fl = Math.hypot(F.x, F.z) || 1;
    g.player.pos.set(F.x - (F.x / fl) * 240, 0, F.z - (F.z / fl) * 240);
    g.player.pos.y = g.world.heightAt(g.player.pos.x, g.player.pos.z) + 0.1;
    step(5);
    return { mustered, order0, battering, opened, first, second, hurt, home: g.militia.orders };
  });
  if (sgres.mustered >= 5 && sgres.order0 === 'hold' && sgres.battering && sgres.opened && sgres.first === 'loosed' && sgres.second === 'nocking' && sgres.hurt && sgres.home === null && !sgerr.length) ok(`siege command: ${sgres.mustered} militia mustered at the war horn, a charge battered the gate down, a volley struck the garrison (the next still nocking), and they went home when you left`);
  else fail(`siege command: ${JSON.stringify(sgres)} ${sgerr.slice(0, 3).join(' | ')}`);
  await sgpg.close();

  // 22b2. Co-op fort raids (X10): vote at the planning table by the war horn; a silent plan makes the garrison slower to
  // notice and pays double if the fort falls before the bell, a loud plan blows the gate, rouses the garrison, cuts off
  // the reinforcements and pays half again for a fast win.
  const frpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  frpg.setDefaultTimeout(240000);
  const frerr = [];
  frpg.on('pageerror', (e) => frerr.push(e.message));
  await frpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await frpg.goto('http://localhost:5199/?syncload&nointro');
  await frpg.waitForFunction(() => window.helarrow !== undefined);
  const frres = await frpg.evaluate(async () => {
  const g = window.helarrow;
  g.renderer.setAnimationLoop(null);
  const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
  const V = g.player.pos.constructor;
  const raid = (zone, loud) => {
    g.startGame('campaign', zone);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.unlocked = () => true;
    g.sinceStart = 999;
    const r = g.forts.rally;
    const tx = r.x + Math.cos(r.yaw) * 4.5, tz = r.z - Math.sin(r.yaw) * 4.5;
    g.player.pos.set(tx, g.world.heightAt(tx, tz) + 0.1, tz);
    step(30);
    const prompt = g.fortRaid.interact(false, 'E');
    g.fortRaid.interact(true, 'E');
    if (loud) g.fortRaid.interact(true, 'E');
    const tallies = g.fortRaid.tallies.slice();
    step(5 * 60 + 10);
    const plan = g.fortRaid.active;
    const members = g.forts.members;
    const watch = members.length ? members[0].watchMul : -1;
    const gate = g.forts.gateOpen, aware = members.filter((e) => e.aware).length;
    // Wait out of the sentries' sight (whether one happens to look toward the gate in these seconds is chance, and a
    // look rings the bell): what is tested is how each plan pays once the fort falls.
    if (!loud) {
      const bx = r.x - Math.sin(r.yaw) * 40, bz = r.z - Math.cos(r.yaw) * 40;
      g.player.pos.set(bx, g.world.heightAt(bx, bz) + 0.1, bz);
    }
    step(12 * 60);
    const after = g.forts.members.length;
    const s0 = g.inventory.shards;
    for (const e of [...g.forts.members, g.forts.warlord].filter(Boolean)) g.enemies.applyDamage(e.id, 999999, 0, false, new V(0, 0, 1), g.localId);
    step(20);
    return { prompt, tallies, plan, watch, gate, aware, members: members.length, after, taken: g.forts.taken, paid: g.inventory.shards - s0, active: g.fortRaid.active };
  };
  return { silent: raid(18, false), loud: raid(4, true) };
});
  const fs_ = frres.silent, fl = frres.loud;
  if (fs_.plan === 'silent' && fs_.watch < 1 && !fs_.gate && fs_.taken && fs_.paid >= 1000 && fl.plan === 'loud' && fl.gate && fl.aware === fl.members && fl.after === fl.members && fl.taken && fl.paid >= 750 && fl.paid < fs_.paid && !frerr.length) ok(`fort raids: a silent plan (watch ×${fs_.watch}) paid +${fs_.paid} ◆, a loud plan blew the gate, roused all ${fl.members}, cut the reinforcements and paid +${fl.paid} ◆`);
  else fail(`fort raids: ${JSON.stringify(frres)} ${frerr.slice(0, 3).join(' | ')}`);
  await frpg.close();

  // 22c. Your own fort (X10): the ruined keep in the Bone Meadows asks for what you lack, rebuilds work by work
  // (solid walls, an open gate), the forge gives once a day, freed townsfolk come as recruits, a live raid is fought
  // off beside them and pays, and a raid while you are away is settled on the keep's strength.
  const kpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  kpg.setDefaultTimeout(180000);
  const kerr = [];
  kpg.on('pageerror', (e) => kerr.push(e.message));
  await kpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await kpg.goto('http://localhost:5199/?syncload&nointro');
  await kpg.waitForFunction(() => window.helarrow !== undefined);
  const kres = await kpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 0);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.unlocked = () => true;
    g.sinceStart = 999;
    g.settings.allies = true;
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    const K = { x: 60, z: -20, r: 11, gate: Math.atan2(6 - 60, -70 + 20) };
    const V = g.player.pos.constructor;
    const put = (ang, d) => { const b = K.gate + ang, x = K.x + Math.sin(b) * d, z = K.z + Math.cos(b) * d; g.player.pos.set(x, g.world.heightAt(x, z) + 0.1, z); };
    put(0.32, 13.5);
    const poor = /still need/.test(g.stronghold.interact(false, 'E') ?? '');
    g.inventory.addShards(5000);
    for (const [id, n] of [['mat-clay', 20], ['mat-resin', 30], ['mat-horn', 20], ['game-hide', 20], ['game-antler', 10], ['game-tusk', 10], ['game-meat', 10]]) g.inventory.add(id, n);
    g.input.press('KeyE'); step(1); g.input.release('KeyE'); step(1);
    for (const [ang, d] of [[0, 11], [2.4, 8], [-2.3, 6], [1.3, 5], [-1.1, 6.5], [Math.PI, 7.5]]) { put(ang, d); g.stronghold.interact(true, 'E'); }
    const built = g.stronghold.state.done.length;
    const y = g.world.heightAt(K.x, K.z) + 1, back = K.gate + Math.PI;
    const walls = g.world.colliders.pointInside(new V(K.x + Math.sin(back) * K.r, y, K.z + Math.cos(back) * K.r)) && !g.world.colliders.pointInside(new V(K.x + Math.sin(K.gate) * K.r, y, K.z + Math.cos(K.gate) * K.r));
    put(1.3, 5);
    g.player.pos.x += 2;
    const v0 = g.inventory.count('vial');
    g.stronghold.interact(true, 'E');
    const forge = g.inventory.count('vial') > v0 && /tomorrow/.test(g.stronghold.interact(false, 'E') ?? '');
    g.profile.add('saved', 12);
    const recruits = g.stronghold.recruits;
    put(0, 0);
    g.stronghold.state.nextRaid = Math.floor(g.time / 300);
    step(3);
    const raiders = g.stronghold.raiding, guards = g.keepGuard.states().length;
    step(600);
    const fought = g.keepGuard.states().some((v) => v.state === 'fight');
    const s0 = g.inventory.shards;
    for (const e of [...g.enemies.enemies.values()]) if (e.alive) g.enemies.applyDamage(e.id, 99999, 0, false, new V(0, 0, 1), g.localId);
    step(30);
    const held = g.stronghold.state.held, paid = g.inventory.shards - s0;
    g.player.pos.set(-150, g.world.heightAt(-150, 60) + 0.1, 60);
    g.time += 1200;
    g.stronghold.state.nextRaid = Math.floor(g.time / 300) - 1;
    step(3);
    const away = g.stronghold.state.held + g.stronghold.state.fallen;
    return { poor, built, walls, forge, recruits, raiders, guards, fought, held, paid, away };
  });
  if (kres.poor && kres.built === 7 && kres.walls && kres.forge && kres.recruits === 4 && kres.raiders >= 4 && kres.guards === 4 && kres.fought && kres.held === 1 && kres.paid > 0 && kres.away === 2 && !kerr.length) ok(`your own fort: rebuilt all ${kres.built} works, ${kres.recruits} recruits fought off ${kres.raiders} raiders (+${kres.paid} ◆), and a raid while away was settled`);
  else fail(`your own fort: ${JSON.stringify(kres)} ${kerr.slice(0, 3).join(' | ')}`);
  await kpg.close();

  // 22d. Horses and hunting dogs (X10): at the keep's kennel take the first pup (it becomes your dog), train it once a
  // day, fit a collar, breed a pup that is born two days later; at the stables train and saddle a horse (it comes to
  // your whistle faster) and breed a foal; then your hunting dog, sent at a Yaksha, bites it.
  const hhpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  hhpg.setDefaultTimeout(180000);
  const hherr = [];
  hhpg.on('pageerror', (e) => hherr.push(e.message));
  await hhpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await hhpg.goto('http://localhost:5199/?syncload&nointro');
  await hhpg.waitForFunction(() => window.helarrow !== undefined);
  const hhres = await hhpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 0);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.unlocked = () => true;
    g.sinceStart = 999;
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    g.stronghold.state.done.push('walls', 'kennel', 'stables');
    g.stronghold.load(0);
    g.husbandry.load(0);
    g.inventory.addShards(9000);
    for (const [id, n] of [['game-hide', 30], ['mat-horn', 10], ['mat-resin', 10], ['game-tusk', 5], ['mat-petal', 5]]) g.inventory.add(id, n);
    const post = (pen, action) => g.husbandry.posts.find((p) => p.pen === pen && p.action === action);
    const at = (p) => { g.player.pos.set(p.x, g.world.heightAt(p.x, p.z) + 0.1, p.z); };
    const use = (pen, action) => { at(post(pen, action)); return g.husbandry.interact(true, 'E'); };
    const ask = (pen, action) => { at(post(pen, action)); return g.husbandry.interact(false, 'E'); };
    const visible = g.husbandry.posts.filter((p) => p.mesh.visible).length;
    // The kennel's first pup, trained and fitted with a collar.
    const pupAsk = ask('kennel', 'heel');
    use('kennel', 'heel');
    const pup = g.husbandry.state.hounds.length, pet = g.settings.pet;
    const h = g.husbandry.state.hounds[0];
    const before = h.stats.slice();
    use('kennel', 'train');
    const trained = h.stats.reduce((a, b) => a + b) - before.reduce((a, b) => a + b);
    const again = ask('kennel', 'train');
    use('kennel', 'gear');
    const collar = h.gear;
    // A second hound, then a pup bred from the two.
    g.husbandry.state.hounds.push({ name: 'Kalu', stats: [6, 6, 6], gear: null });
    use('kennel', 'breed');
    const expecting = g.husbandry.state.expecting.length;
    g.time += 2 * 300 + 10;
    at({ x: 60, z: -20 });
    step(3);
    const born = g.husbandry.state.hounds.length;
    // Horses: two in the stable, trained, saddled and bred.
    g.taming.stable.push({ kind: 'horse', color: 0x6a4024, coat: 'bay', name: 'Gale', from: 0, stats: [5, 5, 5] }, { kind: 'horse', color: 0x1a1210, coat: 'black', name: 'Ash', from: 0, stats: [7, 7, 7] });
    use('stables', 'train');
    const horseTrained = g.taming.stable[0].stats.join(',');
    use('stables', 'gear');
    const saddle = g.taming.stable[0].gear;
    use('stables', 'breed');
    const foal = g.husbandry.state.expecting.some((x) => x.species === 'horse');
    // Whistle the trained, saddled horse: it runs faster than a wild one.
    at({ x: 30, z: -60 });
    const called = g.taming.call();
    const mul = g.taming.out ? g.taming.out.speedMul : 0;
    g.time += 2 * 300 + 10;
    at({ x: 60, z: -20 });
    step(3);
    const stable = g.taming.stable.length;
    // The hunting dog bites a Yaksha it is sent at.
    g.player.pos.set(0, g.world.heightAt(0, 40) + 0.1, 40);
    step(60);
    const e = g.enemies.spawn(0, 8, 52, -1, -1);
    g.enemies.makeSentry(e);
    step(10);
    const hp0 = e.hp;
    g.pets.goCool = 0;
    const sent = g.pets.send(e.pos.clone());
    for (let i = 0; i < 600 && g.pets.local && g.pets.local.cmd === 'go' && !g.pets.local.barked; i++) step(1);
    step(2);
    const bitten = hp0 - (e.alive ? e.hp : 0);
    return { visible, pupAsk, pup, pet, trained, again, collar, expecting, born, horseTrained, saddle, foal, called, mul, stable, sent, bitten, hound: g.husbandry.hound() };
});
  if (hhres.visible === 7 && hhres.pup === 1 && hhres.pet === 'lion' && hhres.trained === 1 && /tomorrow/.test(hhres.again) && hhres.collar === 'collar-spiked' && hhres.expecting === 1 && hhres.born === 3
    && hhres.horseTrained === '6,5,5' && hhres.saddle === 'saddle-riding' && hhres.foal && hhres.called && hhres.mul > 1 && hhres.stable === 3 && hhres.sent && hhres.bitten > 0 && !hherr.length) ok(`horses and hounds: a pup trained and collared, a pup and a foal bred and born, a saddled horse ${hhres.mul.toFixed(2)}× as fast, and ${hhres.hound.name} bit a Yaksha for ${Math.round(hhres.bitten)}`);
  else fail(`horses and hounds: ${JSON.stringify(hhres)} ${hherr.slice(0, 3).join(' | ')}`);
  await hhpg.close();

  // 22e. The tournament circuit (X10): every host land sites a contest field outside its walls; a round of butts at
  // Kyōhana, the running target at Hanyang and the popinjay at Marakanda each beat the rival, and the Cologne final
  // (open once the rest are won) makes you Champion of the Circuit.
  const tnpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  tnpg.setDefaultTimeout(300000);
  const tnerr = [];
  tnpg.on('pageerror', (e) => tnerr.push(e.message));
  await tnpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await tnpg.goto('http://localhost:5199/?syncload&nointro');
  await tnpg.waitForFunction(() => window.helarrow !== undefined);
  const tnres = await tnpg.evaluate(async () => {
  const g = window.helarrow;
  g.renderer.setAnimationLoop(null);
  const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
  const out = {};
  for (const zone of [4, 5, 15, 6, 7, 19, 20, 21, 18]) {
    g.startGame('campaign', zone);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    const f = g.world.fieldAt;
    out[zone] = { field: f ? [Math.round(f.x), Math.round(f.z)] : null, stop: g.tournament.stop?.id };
  }
  const play = (zone) => {
    g.startGame('campaign', zone);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    g.enemies.maxAlive = 0;
    const tm = g.tournament, j = tm.judge, f = g.world.fieldAt;
    if (zone === 18) tm.data.won = ['kyohana', 'hanyang', 'changan', 'vijithapura', 'marakanda', 'istanbul', 'krakow', 'paris'];
    g.player.pos.set(j.x, g.world.heightAt(j.x, j.z) + 0.1, j.z);
    const ask = tm.interact(false, 'E');
    tm.interact(true, 'E');
    tm.interact(true, 'E');
    const started = tm.active;
    g.player.pos.set(f.x, g.world.heightAt(f.x, f.z) + 0.1, f.z);
    const V = g.player.pos.constructor;
    const origin = () => new V(f.x, g.world.heightAt(f.x, f.z) + 1.5, f.z);
    const shoot = (target, lead) => {
      const o = origin();
      const vel = g.arrows.constructor.aimVelocity(o, target, 1);
      g.arrows.fire(o, vel, 0, 1, false, true);
    };
    const W = (root) => { const p = new V(); root.getWorldPosition(p); return p; };
    let n = 0;
    while (tm.active && n < 200) {
      n++;
      const kind = tm.round.stop.kind;
      if (kind === 'butts') { shoot(W(tm.marks[2].root)); step(150); }
      else if (kind === 'popinjay') {
        const vis = tm.marks.filter((m) => m.root.visible);
        const m = vis.find((x) => x.index < 4) ?? vis[0];
        shoot(W(m.root)); step(60);
      } else {
        const a = W(tm.marks[0].root); step(1); const b = W(tm.marks[0].root);
        const d = a.distanceTo(origin());
        const flight = d / g.arrows.constructor.aimVelocity(origin(), b, 1).length();
        shoot(b.clone().add(b.clone().sub(a).multiplyScalar(60 * flight * 1.05))); step(50);
      }
    }
    return { ask, started, best: tm.state.best[tm.stop.id], par: tm.stop.par, won: tm.state.won.includes(tm.stop.id), champion: tm.state.champion, shots: n };
  };
  out.butts = play(4);
  out.running = play(5);
  out.popinjay = play(7);
  out.final = play(18);
  return out;
});
  const fields = [4, 5, 15, 6, 7, 19, 20, 21, 18].filter((z) => tnres[z].field && tnres[z].stop).length;
  if (fields === 9 && ['butts', 'running', 'popinjay', 'final'].every((k) => tnres[k].started && tnres[k].won) && tnres.final.champion && !tnerr.length) ok(`tournament circuit: 9 fields sited; butts ${tnres.butts.best}, running ${tnres.running.best} and popinjay ${tnres.popinjay.best} beat their rivals, and the Cologne final crowned a champion`);
  else fail(`tournament circuit: ${JSON.stringify(tnres)} ${tnerr.slice(0, 3).join(' | ')}`);
  await tnpg.close();

  // 22f. The finale (X10, Act XXIII): the Gathering of Inks trial on the blank page musters every recruited ally with
  // townsfolk from every land; they go home when the trial ends, and the Last Line's target is the Erasure.
  const fnpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  fnpg.setDefaultTimeout(240000);
  const fnerr = [];
  fnpg.on('pageerror', (e) => fnerr.push(e.message));
  await fnpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await fnpg.goto('http://localhost:5199/?syncload&nointro');
  await fnpg.waitForFunction(() => window.helarrow !== undefined);
  const fnres = await fnpg.evaluate(async () => {
  const g = window.helarrow;
  g.renderer.setAnimationLoop(null);
  const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
  g.startGame('campaign', 10);
  for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
  for (const id of ['edmund', 'tomoe', 'ulrich', 'kiya', 'mai']) g.allies.recruited.add(id);
  const out = { storyOn: g.storyOn };
  // Jump the story to the Gathering's trial step.
  const find = (id) => { for (let i = 0; i < 200; i++) { g.story.load({ v: 20, chapter: i, step: 0, count: 0, seen: true, id }); if (g.story.chapter?.id === id) return i; } return -1; };
  const gi = find('gathering');
  g.story.load({ v: 20, chapter: gi, step: 1, count: 0, seen: true, id: 'gathering' });
  out.chapter = g.story.chapter?.id;
  const tr = g.story.activeTrial();
  out.trial = tr ? [tr.goal.x, tr.goal.z, tr.goal.radius] : null;
  if (tr) {
    g.player.pos.set(tr.goal.x + 5, g.world.heightAt(tr.goal.x + 5, tr.goal.z) + 0.1, tr.goal.z);
    step(60);
    out.running = g.trial.running;
    out.host = g.keepGuard.states().length;
    step(400);
    out.fighting = g.keepGuard.states().filter((v) => v.state === 'fight' || v.state === 'hold').length;
    // Leave the ring: the trial stops and the host goes home.
    g.player.pos.set(tr.goal.x + 120, g.world.heightAt(tr.goal.x + 120, tr.goal.z), tr.goal.z);
    step(60);
    out.after = g.trial.running;
    out.home = g.keepGuard.states().filter((v) => v.state === 'home' || v.state === 'gone').length;
  }
  // The finale's boss.
  const li = find('last-line');
  g.story.load({ v: 20, chapter: li, step: 0, count: 0, seen: true, id: 'last-line' });
  out.final = g.story.chapter?.id;
  out.goal = g.story.chapter?.steps[0].goal.name;
  return out;
});
  if (fnres.chapter === 'gathering' && fnres.running && fnres.host >= 10 && fnres.fighting > 0 && !fnres.after && fnres.home === fnres.host && fnres.final === 'last-line' && fnres.goal === 'The Erasure' && !fnerr.length) ok(`finale: ${fnres.host} allies held the blank page and went home after, and the Last Line hunts the Erasure`);
  else fail(`finale: ${JSON.stringify(fnres)} ${fnerr.slice(0, 3).join(' | ')}`);
  await fnpg.close();

  // 22f2. Model loading (docs/CHARACTER-MODELS.md, "Loading"): a land loaded the real way (no ?syncload) waits behind
  // its loading screen for its models, so it opens with nothing left to load and the hero in their model; then
  // the models no land has asked for yet are fetched in idle time.
  const mlpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  mlpg.setDefaultTimeout(240000);
  const mlerr = [];
  mlpg.on('pageerror', (e) => mlerr.push(e.message));
  // Served under the game server's real Content Security Policy (server/security.ts), as the desktop build and the
  // web server serve it: a policy that blocks the loader reading a model's packed textures left every model white.
  const secSrc = (await import('node:fs')).readFileSync(new URL('../../server/security.ts', import.meta.url), 'utf8');
  const pageCsp = [...secSrc.slice(secSrc.indexOf('PAGE_CSP'), secSrc.indexOf("].join('; ')")).matchAll(/^\s*"([^"]+)",/gm)].map((m) => m[1]).join('; ');
  const cspErr = [];
  mlpg.on('console', (m) => { if (/Content Security Policy/.test(m.text())) cspErr.push(m.text().slice(0, 120)); });
  await mlpg.route('http://localhost:5199/?*', async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, headers: { ...r.headers(), 'content-security-policy': pageCsp } }); });
  await mlpg.addInitScript(() => {
    localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1');
    // Every model file fetched (the loader and the prefetch both fetch).
    window.glbFetched = new Set();
    const f = window.fetch.bind(window);
    window.fetch = (input, init) => { const u = typeof input === 'string' ? input : input.url; if (u.endsWith('.glb')) window.glbFetched.add(u.split('/').pop()); return f(input, init); };
  });
  await mlpg.goto('http://localhost:5199/?nointro');
  await mlpg.waitForFunction(() => window.helarrow !== undefined);
  const mlres = await mlpg.evaluate(async () => {
    const g = window.helarrow;
    const loads = await import('/src/core/modelLoads.ts');
    const labels = new Set();
    const prog = g.loadingScreen.progress.bind(g.loadingScreen);
    g.loadingScreen.progress = (k, label) => { labels.add(label.replace(/ \(.*\)$/, '')); return prog(k, label); };
    const t0 = performance.now();
    // A land other than the one behind the menu, so it loads behind its loading screen.
    g.startGame('campaign', 1);
    await new Promise((r) => setTimeout(r, 50));
    while (g.loading || g.state !== 'playing') await new Promise((r) => setTimeout(r, 100));
    const took = Math.round(performance.now() - t0);
    const pendingAtOpen = loads.loadsPending();
    const body = g.player.model.body;
    const models = () => window.glbFetched;
    const atOpen = models().size;
    // Idle prefetch: give it a while to fetch the rest.
    const t1 = performance.now();
    while (models().size < 30 && performance.now() - t1 < 60000) await new Promise((r) => setTimeout(r, 250));
    const maps = [];
    body?.model?.traverse((o) => { if (o.isMesh) maps.push(!!o.material.map?.image); });
    return { labels: [...labels], took, pendingAtOpen, hero: body?.id ?? null, worn: !!body?.model, textured: maps.length > 0 && maps.every(Boolean), atOpen, later: models().size };
  });
  if (mlres.labels.includes('Calling the people') && mlres.pendingAtOpen === 0 && mlres.hero === 'ranger' && mlres.worn && mlres.textured && !cspErr.length && mlres.later >= 30 && mlres.later > mlres.atOpen && !mlerr.length) ok(`model loading: under the real security policy the land opened after ${(mlres.took / 1000).toFixed(1)} s with ${mlres.atOpen} models loaded and none pending, Kumara in his model with its textures; ${mlres.later} model files fetched once idle`);
  else fail(`model loading: ${JSON.stringify(mlres)} ${[...cspErr, ...mlerr].slice(0, 3).join(' | ')}`);
  await mlpg.close();

  // 22f3. Missions one by one: a mission's progress climbs from 0 to 100% (the HUD bar), the Level Complete card shows
  // the next mission and, with no answer, goes on to it by itself after 5 s; no companion unless one is picked, and a
  // picked lion fights the enemies near you.
  const mfpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  mfpg.setDefaultTimeout(240000);
  const mferr = [];
  mfpg.on('pageerror', (e) => mferr.push(e.message));
  await mfpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await mfpg.goto('http://localhost:5199/?syncload&nointro');
  await mfpg.waitForFunction(() => window.helarrow !== undefined);
  const mfres = await mfpg.evaluate(async () => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    const out = { petDefault: g.settings.pet };
    g.startGame('campaign', 0, false, 0);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.story.load({ v: 20, chapter: 0, step: 0, count: 0, seen: true, id: 'prologue' });
    out.pct0 = g.story.percent();
    g.story.progress.step = Math.max(1, g.story.chapter.steps.length - 1);
    out.pct1 = g.story.percent();
    step(2);
    out.strip = document.querySelector('.ls-pct')?.textContent ?? null;
    out.petNow = g.pets.localPet;
    // The Level Complete card: the next mission's preview, then on by itself.
    g.levels.done(g.story.chapter, 'test');
    out.card = g.levelCard.open;
    out.preview = document.querySelector('.lc-preview .lc-prev-title')?.textContent ?? null;
    out.count = document.querySelector('.lc-count')?.textContent ?? null;
    await new Promise((r) => setTimeout(r, 6500));
    out.after = { open: g.levelCard.open, state: g.state };
    // A lion picked as companion fights a Yaksha that comes near.
    g.settings.pet = 'lion';
    g.applySettings();
    step(30);
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    const p = g.player.pos;
    const e = g.enemies.spawn(0, p.x + 5, p.z + 5, -1, -1);
    let strikes = 0;
    const st = g.pets.host.strike;
    g.pets.host.strike = (id, dmg) => { strikes++; return st(id, dmg); };
    g.player.iFrames = 99;
    for (let i = 0; i < 480 && strikes < 2; i++) step(1);
    out.lion = { pet: g.pets.localPet, strikes, hurt: !e.alive || e.hp < e.maxHp };
    return out;
  });
  if (mfres.petDefault === 'none' && mfres.petNow === 'none' && mfres.pct0 === 0 && mfres.pct1 > 0 && mfres.pct1 < 100 && mfres.strip === `${mfres.pct1}%` && mfres.card && mfres.preview && mfres.count === '5' && !mfres.after.open && mfres.after.state === 'playing' && mfres.lion.pet === 'lion' && mfres.lion.strikes >= 1 && mfres.lion.hurt && !mferr.length) ok(`missions one by one: progress ${mfres.pct0}% → ${mfres.pct1}% on the HUD; the card showed the next mission (${mfres.preview}) and went on by itself after 5 s; no companion by default, and a picked lion struck a Yaksha ${mfres.lion.strikes}×`);
  else fail(`missions one by one: ${JSON.stringify(mfres)} ${mferr.slice(0, 3).join(' | ')}`);
  await mfpg.close();

  // 22g. Chunky characters and musketeers (V6): the chunky style gives the hero a big head, short legs and big hands
  // (and back again for classic), and a musketeer backs off to range, shoulders his gun and lands a heavy shot.
  const mkpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  mkpg.setDefaultTimeout(240000);
  const mkerr = [];
  mkpg.on('pageerror', (e) => mkerr.push(e.message));
  // Nila, the figure built in code (the default hero, Kumara, wears a model that keeps its own shape).
  await mkpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false, characterStyle: 'chunky', hero: 'nila', look: {} })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await mkpg.goto('http://localhost:5199/?syncload&nointro');
  await mkpg.waitForFunction(() => window.helarrow !== undefined);
  const mkres = await mkpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 0);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    g.sinceStart = 999;
    // The figure built in code (every playable hero wears a model, which keeps its own shape).
    g.settings.look = { ...g.settings.look, model: undefined, ownFigure: true };
    g.player.model.applyLook(g.settings.look);
    const r = g.player.model.rig;
    const chunky = { head: r.head.scale.x, hip: Math.round(r.dims.hipHeight * 100) / 100, hand: r.handL.scale.x };
    g.settings.characterStyle = 'classic';
    g.applySettings();
    const classic = { head: r.head.scale.x, hip: Math.round(r.dims.hipHeight * 100) / 100 };
    g.settings.characterStyle = 'chunky';
    g.applySettings();
    const p = g.player.pos;
    const e = g.enemies.spawn(2, p.x + 6, p.z + 6, -1, -1);
    g.enemies.makeHuman(e, 'mercs', 'gunner');
    step(180);
    const hits = [];
    const dp = g.damagePlayer.bind(g);
    g.damagePlayer = (id, dmg, from) => { hits.push(dmg); return dp(id, dmg, from); };
    g.enemies.alarm(e);
    for (let i = 0; i < 900 && !hits.includes(30); i++) step(1);
    return { chunky, classic, gun: e.role, archer: e.archer?.damage, dist: Math.round(e.pos.distanceTo(p)), hits: hits.slice(0, 3) };
  });
  if (mkres.chunky.head > 1.3 && mkres.chunky.hand > 1.3 && mkres.chunky.hip < mkres.classic.hip && mkres.classic.head === 1 && mkres.gun === 'gunner' && mkres.hits.includes(30) && mkres.dist > 9 && !mkerr.length) ok(`chunky characters: big head (×${mkres.chunky.head}), shorter legs (hips ${mkres.chunky.hip} m vs ${mkres.classic.hip} m), and a musketeer fell back to ${mkres.dist} m and landed a 30-point shot`);
  else fail(`chunky characters: ${JSON.stringify(mkres)} ${mkerr.slice(0, 3).join(' | ')}`);
  await mkpg.close();

  // 22h. Ambient detail and the musket reload (V7, V8): Yamato is dressed with logs, stumps, mushrooms, ferns,
  // boulders, reeds and lily pads, butterflies fly by day, and a musketeer who has fired stands his gun up and works
  // the ramrod down the barrel before he shoulders it again.
  const ampg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  ampg.setDefaultTimeout(240000);
  const amerr = [];
  ampg.on('pageerror', (e) => amerr.push(e.message));
  await ampg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await ampg.goto('http://localhost:5199/?syncload&nointro');
  await ampg.waitForFunction(() => window.helarrow !== undefined);
  const amres = await ampg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 4);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    g.sinceStart = 999;
    const placed = { ...g.world.ambient.placed };
    const wings = g.world.ambient.wingL.count;
    const p = g.player.pos;
    const e = g.enemies.spawn(2, p.x + 3, p.z + 12, -1, -1);
    g.enemies.makeHuman(e, 'mercs', 'gunner');
    step(180);
    g.enemies.alarm(e);
    let fired = false, reloading = 0;
    const rods = new Set();
    for (let i = 0; i < 1500; i++) {
      step(1);
      if (e.state === 4) fired = true;
      const h = e.human;
      if (fired && h.reloadT !== null) {
        reloading++;
        rods.add(Math.round(h.ramrod.position.z * 10));
      }
      if (fired && reloading > 0 && h.reloadT === null && e.cooldown <= 0.35) break;
    }
    return { placed, wings, fired, reloading, rods: rods.size };
  });
  // The modelled nature (public/models/nature.glb) has replaced the shapes built in code: Yamato's cherries and
  // pines, and the logs, mushrooms, boulders and flower patches.
  await ampg.waitForFunction(() => window.helarrow.world.ambient.modelled.size >= 4 && window.helarrow.world.foliage.modelled.size >= 2, null, { timeout: 60000 }).catch(() => undefined);
  const amnat = await ampg.evaluate(() => ({ trees: [...window.helarrow.world.foliage.modelled].sort(), props: [...window.helarrow.world.ambient.modelled].sort() }));
  amres.nature = amnat;
  const amp = amres.placed;
  if (['log', 'stump', 'mushrooms', 'fern', 'boulders', 'reeds', 'lily', 'flowers'].every((k) => amp[k] > 10) && ['pine', 'sakura'].every((k) => amnat.trees.includes(k)) && ['boulders', 'flowers', 'log', 'mushrooms'].every((k) => amnat.props.includes(k)) && amres.wings > 0 && amres.fired && amres.reloading > 60 && amres.rods > 4 && !amerr.length) ok(`ambient and reload: ${amp.log} logs, ${amp.fern} ferns, ${amp.flowers} flower patches, ${amp.reeds} reed clumps and ${amp.lily} lily pads in Yamato; modelled ${amnat.trees.join(', ')} trees and ${amnat.props.join(', ')}; ${amres.wings} butterflies, and a musketeer worked his ramrod through ${amres.rods} positions over ${(amres.reloading / 60).toFixed(1)} s of reload`);
  else fail(`ambient and reload: ${JSON.stringify(amres)} ${amerr.slice(0, 3).join(' | ')}`);
  await ampg.close();

  // 22i. New enemy types (W4): a grenadier's bomb bursts beside you, a war-drummer's beat lifts the blades round him,
  // an armoured brute's plate turns body shots (not headshots) behind his tower shield, and a cannoneer stays at his
  // gun and lands a shell from long range.
  const w4pg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  w4pg.setDefaultTimeout(300000);
  const w4err = [];
  w4pg.on('pageerror', (e) => w4err.push(e.message));
  await w4pg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await w4pg.goto('http://localhost:5199/?syncload&nointro');
  await w4pg.waitForFunction(() => window.helarrow !== undefined);
  const w4res = await w4pg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 4);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.sinceStart = 999;
    const clear = () => { for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id); };
    const p = g.player.pos;
    const V = p.constructor;
    const make = (role, dx, dz, kind) => { const e = g.enemies.spawn(kind, p.x + dx, p.z + dz, -1, -1); g.enemies.makeHuman(e, 'mercs', role); return e; };
    const hits = [];
    const dp = g.damagePlayer.bind(g);
    g.damagePlayer = (id, dmg, from) => { hits.push(Math.round(dmg)); return dp(id, dmg, from); };
    const out = {};
    // Grenadier: a bomb lands and its burst hurts.
    clear(); hits.length = 0;
    const gr = make('grenadier', 4, 14, 2);
    step(180); g.enemies.alarm(gr);
    for (let i = 0; i < 900 && !hits.length; i++) step(1);
    out.grenadier = { hits: hits.slice(0, 2), props: gr.human.rig.handR.children.length };
    // Drummer: his beat lifts the blades round him.
    clear();
    const dr = make('drummer', 3, 14, 2);
    const mates = [make('blade', 5, 16, 0), make('blade', 1, 16, 0)];
    step(180); g.enemies.alarm(dr); for (const m of mates) g.enemies.alarm(m);
    let lifted = 0;
    for (let i = 0; i < 900 && !lifted; i++) { step(1); lifted = mates.filter((m) => m.beatT > 0).length; }
    out.drummer = { lifted, beat: Math.round(mates[0].beatT * 10) / 10 };
    // Brute: plate and a tower shield.
    clear();
    const br = make('brute', 2, 10, 1);
    step(180);
    const hp0 = br.hp;
    g.enemies.applyDamage(br.id, 100, 0, false, new V(-Math.sin(br.yaw + Math.PI), 0, -Math.cos(br.yaw + Math.PI)), g.localId);
    const backHit = hp0 - br.hp;
    const hp1 = br.hp;
    g.enemies.applyDamage(br.id, 100, 0, true, new V(0, 0, 1), g.localId);
    const headHit = hp1 - br.hp;
    out.brute = { maxHp: Math.round(br.maxHp), back: Math.round(backHit), head: Math.round(headHit), shield: br.hasShield, dmgMul: br.dmgMul };
    // Cannoneer: a shell from long range.
    clear(); hits.length = 0;
    const cn = make('cannoneer', 10, 45, 2);
    step(180); g.enemies.alarm(cn);
    const start = cn.pos.clone();
    for (let i = 0; i < 1500 && !hits.length; i++) step(1);
    out.cannoneer = { hits: hits.slice(0, 2), cannon: !!cn.cannon, moved: Math.round(cn.pos.distanceTo(start) * 10) / 10, dist: Math.round(cn.pos.distanceTo(p)) };
    return out;
  });
  const { grenadier: w4g, drummer: w4d, brute: w4b, cannoneer: w4c } = w4res;
  if (w4g.hits.length && w4g.hits[0] > 0 && w4d.lifted >= 2 && w4b.shield && w4b.back < w4b.head && w4b.dmgMul > 1 && w4c.cannon && w4c.moved < 0.5 && w4c.hits.length && w4c.dist > 34 && !w4err.length) ok(`new enemies: a grenadier's bomb hit for ${w4g.hits[0]}, a drum beat lifted ${w4d.lifted} blades, a brute's plate cut a body shot to ${w4b.back} (headshot ${w4b.head}), and a cannoneer hit for ${w4c.hits[0]} from ${w4c.dist} m`);
  else fail(`new enemies: ${JSON.stringify(w4res)} ${w4err.slice(0, 3).join(' | ')}`);
  await w4pg.close();

  // 22j. A gun for the hero (W3): the musket hits harder than a full-drawn bow and is then empty; the trigger on an
  // empty barrel starts the reload and nothing fires until it is done; the pistol fires twice and reloads on the key.
  const gnpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  gnpg.setDefaultTimeout(240000);
  const gnerr = [];
  gnpg.on('pageerror', (e) => gnerr.push(e.message));
  await gnpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await gnpg.goto('http://localhost:5199/?syncload&nointro');
  await gnpg.waitForFunction(() => window.helarrow !== undefined);
  const gnres = await gnpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 0);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    g.sinceStart = 999;
    const p = g.player;
    // A brute of a target straight ahead, and the crosshair pinned on its chest.
    const fwd = g.cam.flatForward(new p.pos.constructor());
    const e = g.enemies.spawn(1, p.pos.x + fwd.x * 14, p.pos.z + fwd.z * 14, -1, -1);
    g.enemies.makeSentry(e);
    step(60);
    e.maxHp = e.hp = 100000;
    p.aimPoint = () => e.pos.clone().setY(e.pos.y + 1.3 * e.def.scale);
    // Every shot here is a plain one: a 10 % critical hit (x1.8) on the bow would make the comparison a coin toss.
    const pull = (hold) => {
      const roll = Math.random;
      Math.random = () => 0.99;
      try { g.input.press('Mouse0'); step(hold); g.input.release('Mouse0'); step(45); } finally { Math.random = roll; }
    };
    const out = {};
    // The bow, for comparison: a full draw.
    let hp = e.hp;
    pull(80);
    out.bow = Math.round(hp - e.hp);
    // The musket.
    g.settings.ranged = 'musket';
    step(2);
    out.musket = { ranged: p.ranged, rounds0: p.gunRounds };
    hp = e.hp;
    pull(30);
    out.musket.hit = Math.round(hp - e.hp);
    out.musket.rounds1 = p.gunRounds;
    // Empty: the trigger starts the reload instead, and nothing fires until it is done.
    hp = e.hp;
    g.input.press('Mouse0'); step(2); g.input.release('Mouse0'); step(2);
    out.musket.reloading = p.gunReload !== null;
    pull(20);
    out.musket.firedEmpty = Math.round(hp - e.hp);
    let frames = 0;
    while (p.gunReload !== null && frames < 600) { step(1); frames++; }
    out.musket.reloadSeconds = Math.round((frames + 69) / 6) / 10;
    out.musket.rounds2 = p.gunRounds;
    hp = e.hp;
    pull(30);
    out.musket.hit2 = Math.round(hp - e.hp);
    // The pistol: two quick shots, then the reload key.
    g.settings.ranged = 'pistol';
    step(2);
    out.pistol = { rounds0: p.gunRounds };
    hp = e.hp;
    pull(15);
    const first = Math.round(hp - e.hp);
    hp = e.hp;
    pull(15);
    out.pistol.hits = [first, Math.round(hp - e.hp)];
    out.pistol.rounds1 = p.gunRounds;
    g.input.press('Digit9'); step(2); g.input.release('Digit9');
    out.pistol.reloading = p.gunReload !== null;
    // Back to the bow.
    g.settings.ranged = 'bow';
    step(2);
    out.back = p.ranged;
    return out;
  });
  const gunM = gnres.musket, gunP = gnres.pistol;
  if (gnres.bow > 0 && gunM.ranged === 'musket' && gunM.rounds0 === 1 && gunM.hit > gnres.bow && gunM.rounds1 === 0 && gunM.reloading && gunM.firedEmpty === 0 && gunM.reloadSeconds > 2 && gunM.rounds2 === 1 && gunM.hit2 > 0
    && gunP.rounds0 === 2 && gunP.hits.every((h) => h > gnres.bow) && gunP.rounds1 === 0 && gunP.reloading && gnres.back === 'bow' && !gnerr.length) ok(`hero's gun: the musket hit for ${gunM.hit} (bow ${gnres.bow}), reloaded in ${gunM.reloadSeconds} s from an empty trigger pull, and the pistol fired twice for ${gunP.hits.join(' and ')}`);
  else fail(`hero's gun: ${JSON.stringify(gnres)} ${gnerr.slice(0, 3).join(' | ')}`);
  await gnpg.close();

  // 22k. Living towns (W2): by day the stalls are open, the washing is out, smoke rises and the hens are about with a
  // child after them; a hen runs from your feet; at night the stalls are covered, the washing is in and hens and
  // children are indoors; in the morning it all comes back; and Yakshas in the village send them in by day.
  const twpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  twpg.setDefaultTimeout(240000);
  const twerr = [];
  twpg.on('pageerror', (e) => twerr.push(e.message));
  await twpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await twpg.goto('http://localhost:5199/?syncload&nointro');
  await twpg.waitForFunction(() => window.helarrow !== undefined);
  const twres = await twpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    // Yakshas wandering into a village send everyone indoors (that is the rule), so the check keeps the land clear of them.
    const step = (n) => { for (let i = 0; i < n; i++) { if (i % 30 === 0) for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id); g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 4);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.sinceStart = 999;
    const tl = g.townLife, out = {};
    out.day = tl.state();
    // Stand in the first village: its hens peck about, and a child sets off after one.
    const [hx, hz] = tl.sites().flock;
    g.player.pos.set(hx + 11, g.world.heightAt(hx + 11, hz + 11), hz + 11);
    out.chased = false;
    for (let i = 0; i < 60 * 20 && !out.chased; i++) { step(1); out.chased = tl.state().chasers.chasing > 0; }
    // Step up to a hen: she runs.
    const hen = tl.hens().find((h) => h.village === 0 && !h.inside && h.mode !== 'flee');
    const before = { x: hen.x, z: hen.z };
    g.player.pos.set(hen.x + 1.2, g.world.heightAt(hen.x, hen.z), hen.z);
    step(45);
    const now = tl.hens().reduce((best, h) => (h.village === 0 && Math.hypot(h.x - before.x, h.z - before.z) < Math.hypot(best.x - before.x, best.z - before.z) ? h : best), { x: 1e9, z: 1e9 });
    out.scattered = tl.state().hens.fleeing;
    out.ran = Math.round(Math.hypot(now.x - before.x, now.z - before.z) * 10) / 10;
    // Night: every stall is covered in its own time, the washing comes in, hens and children go indoors.
    g.player.pos.set(hx + 11, g.world.heightAt(hx + 11, hz + 11), hz + 11);
    const night = tl.host.night;
    tl.host.night = () => 0.8;
    step(60 * 30);
    out.night = tl.state();
    out.homeHens = tl.hens().filter((h) => h.village === 0 && h.inside).length;
    out.flock = tl.hens().filter((h) => h.village === 0).length;
    // Yakshas in the village by day: the same, at once.
    tl.host.night = night;
    step(60 * 30);
    out.morning = tl.state();
    out.outHens = tl.hens().filter((h) => h.village === 0 && !h.inside).length;
    const raider = g.enemies.spawn(0, hx + 6, hz, -1, -1);
    g.enemies.makeSentry(raider);
    for (let i = 0; i < 60 * 25; i++) { g.update(1 / 60); g.input.endFrame(); }
    out.raid = { hens: tl.hens().filter((h) => h.village === 0 && h.inside).length, stalls: tl.state().stalls.shut };
    return out;
  });
  const twn = twres.night;
  if (twres.day.stalls.total >= 4 && twres.day.stalls.shut === 0 && twres.day.vents >= 10 && twres.day.lines >= 3 && twres.day.washing === 1 && twres.day.hens.out === twres.day.hens.total && twres.day.hens.total >= 9
    && twres.chased && twres.scattered >= 1 && twres.ran > 1.5
    && twn.stalls.shut === twn.stalls.total && twn.washing === 0 && twres.homeHens === twres.flock && twn.chasers.out < twn.chasers.total
    && twres.morning.stalls.shut === 0 && twres.morning.washing === 1 && twres.outHens === twres.flock && twres.raid.hens === twres.flock && twres.raid.stalls === 0 && !twerr.length)
    ok(`living towns: ${twres.day.stalls.total} stalls open by day and all shut at night, ${twres.day.vents} chimneys smoking, ${twres.day.lines} washing lines taken in for the dark, a hen ran ${twres.ran} m from the hero, and ${twres.flock} hens roosted at night and when Yakshas came`);
  else fail(`living towns: ${JSON.stringify(twres)} ${twerr.slice(0, 3).join(' | ')}`);
  await twpg.close();

  // 22l. New powers (W1): Ink Step carries the hero ahead and cuts what stood in the way; Winter Brush freezes what is
  // in front and the next blow shatters it; Mending Circle heals only while you stand in it; Ink Vortex drags foes to
  // the middle and bursts; and the loadout takes them.
  const pwpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  pwpg.setDefaultTimeout(240000);
  const pwerr = [];
  pwpg.on('pageerror', (e) => pwerr.push(e.message));
  await pwpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await pwpg.goto('http://localhost:5199/?syncload&nointro');
  await pwpg.waitForFunction(() => window.helarrow !== undefined);
  const pwres = await pwpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 0);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    const clear = () => { for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id); };
    clear();
    g.sinceStart = 999;
    const p = g.player, V = p.pos.constructor, pw = g.powers;
    const ready = () => { for (const k of Object.keys(pw.cooldown)) pw.cooldown[k] = 0; p.ink = p.maxInk; };
    const fwd = () => g.cam.flatForward(new V());
    const foe = (d, side = 0, kind = 0) => { const f = fwd(); const e = g.enemies.spawn(kind, p.pos.x + f.x * d + f.z * side, p.pos.z + f.z * d - f.x * side, -1, -1); g.enemies.makeSentry(e); return e; };
    const tough = (...list) => { step(30); for (const e of list) e.maxHp = e.hp = 1000; };
    const out = {};
    // Ink Step: the hero lands ahead; a foe in the way is cut and staggered, one off to the side is not.
    {
      const a = foe(6), b = foe(6, 6);
      tough(a, b);
      ready();
      const from = p.pos.clone();
      const ok = pw.castId('step');
      step(2);
      out.step = { ok, moved: Math.round(p.pos.distanceTo(from) * 10) / 10, cut: 1000 - a.hp, stun: a.stun > 0, spared: 1000 - b.hp, safe: p.iFrames > 0, cd: Math.round(pw.cooldown.step) };
    }
    // Winter Brush: the three in front freeze (the one behind does not); the next blow shatters the ice, once.
    {
      clear(); step(30);
      const a = foe(7, -2), b = foe(11, 3), c = foe(-6), d = foe(8, 0, 1);
      tough(a, b, c, d);
      ready();
      const ok = pw.castId('frost');
      step(6);
      out.frost = { ok, frozen: [a, b, c, d].map((e) => pw.frozen.has(e.id)), stunned: [a, b, d].every((e) => e.stun > 3), hurt: [a, b, c, d].map((e) => 1000 - e.hp) };
      out.frost.shatter = pw.strike(a.id);
      out.frost.again = pw.strike(a.id);
      step(60 * 5);
      out.frost.melted = pw.frozen.size === 0;
    }
    // Mending Circle: heals while you stand in it, not once you leave.
    {
      clear(); step(10);
      ready();
      p.health = 20;
      const ok = pw.castId('mend');
      step(60 * 3);
      const inside = Math.round(p.health);
      const f = fwd();
      p.pos.x += f.x * 12; p.pos.z += f.z * 12;
      const left = p.health;
      step(60);
      out.mend = { ok, inside, outsideGain: Math.round((p.health - left) * 10) / 10 };
      step(60 * 5);
      out.mend.gone = pw.circles.length === 0;
    }
    // Ink Vortex: drags the ring of foes to the middle unhurt, then bursts.
    {
      clear(); step(10);
      const f = fwd();
      const centre = new V(p.pos.x + f.x * 18, 0, p.pos.z + f.z * 18);
      centre.y = g.world.heightAt(centre.x, centre.z);
      const foes = [[14, -5], [22, 6], [24, -3], [13, 4], [18, 8]].map(([d, s]) => foe(d, s));
      tough(...foes);
      ready();
      const aim = p.aimPoint;
      p.aimPoint = () => centre.clone();
      const dist = () => foes.map((e) => Math.round(Math.hypot(e.pos.x - centre.x, e.pos.z - centre.z) * 10) / 10);
      const before = dist();
      const ok = pw.castId('vortex');
      step(60 * 3 - 4);
      const packed = dist(), unhurt = foes.every((e) => e.hp === 1000);
      step(20);
      p.aimPoint = aim;
      out.vortex = { ok, before, packed, unhurt, burst: foes.map((e) => 1000 - e.hp), gone: pw.whirls.length === 0 };
    }
    // The loadout takes the new powers, and the fourth slot stays the ultimate.
    g.settings.loadout = ['step', 'frost', 'vortex'];
    g.applySettings();
    out.loadout = pw.loadout.join(',');
    out.hud = pw.hudState().map((s) => s.name);
    return out;
  });
  const pwS = pwres.step, pwF = pwres.frost, pwM = pwres.mend, pwV = pwres.vortex;
  if (pwS.ok && pwS.moved > 12 && pwS.cut > 0 && pwS.stun && pwS.spared === 0 && pwS.safe && pwS.cd === 9
    && pwF.ok && pwF.frozen.join() === 'true,true,false,true' && pwF.stunned && pwF.hurt[2] === 0 && pwF.hurt[0] > 0 && pwF.shatter === 1.5 && pwF.again === 1 && pwF.melted
    && pwM.ok && pwM.inside >= 45 && pwM.outsideGain < 6 && pwM.gone
    && pwV.ok && pwV.packed.every((d) => d < 2.5) && pwV.before.every((d) => d > 5) && pwV.unhurt && pwV.burst.every((d) => d > 30) && pwV.gone
    && pwres.loadout === 'step,frost,vortex,thunder' && pwres.hud[0] === 'Ink Step' && !pwerr.length)
    ok(`new powers: Ink Step carried the hero ${pwS.moved} m and cut for ${pwS.cut}; Winter Brush froze the three in front and the ice shattered for ×${pwF.shatter}; Mending Circle healed 20 → ${pwM.inside}; Ink Vortex packed five foes to ${Math.max(...pwV.packed)} m and burst for ${pwV.burst[0]}`);
  else fail(`new powers: ${JSON.stringify(pwres)} ${pwerr.slice(0, 3).join(' | ')}`);
  await pwpg.close();

  // 22m. A partner's gun (W3): their musket shows in place of the bow, the ramrod comes out as they reload, their shot is a ball, and the pistol and bow switch over.
  const cgpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  cgpg.setDefaultTimeout(240000);
  const cgerr = [];
  cgpg.on('pageerror', (e) => cgerr.push(e.message));
  await cgpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await cgpg.goto('http://localhost:5199/?syncload&nointro');
  await cgpg.waitForFunction(() => window.helarrow !== undefined);
  const cgres = await cgpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 0);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.sinceStart = 999;
    const p = g.player.pos;
    // A partner joins, carrying a musket.
    g.addRemote({ id: 'p2', name: 'Kavi', look: g.player.model.currentLook });
    const r = g.remotes.get('p2');
    const st = (extra) => ({ p: [p.x + 3, p.y, p.z + 2], y: 0, ap: 0, sp: 0, f: 1, d: 0, i: 0, h: 100, w: 0, ...extra });
    const out = {};
    for (let k = 0; k < 6; k++) { r.push(st({ g: 1 })); step(5); }
    out.musket = { ranged: r.ranged, shown: !!r.model.gunBuilt.get('musket')?.visible, bowHidden: r.model.rig.socketL.children.filter((o) => !r.model.gunGroups.has(o)).every((o) => !o.visible) };
    // Reloading: the ramrod comes out.
    for (let k = 0; k < 6; k++) { r.push(st({ g: 1, rl: 0.5 })); step(5); }
    out.reload = { phase: r.model.reloadT, rodOut: r.model.ramrod ? +r.model.ramrod.position.y.toFixed(3) : null };
    for (let k = 0; k < 4; k++) { r.push(st({ g: 1 })); step(5); }
    out.reloadDone = r.model.reloadT;
    // Their shot arrives: a ball, not an arrow.
    const before = g.arrows.arrows.length;
    g.onNetEvent('p2', { k: 'arrow', o: [p.x + 3, p.y + 1.5, p.z + 2], v: [0, 0, 90], i: 0, g: 1 });
    const ball = g.arrows.arrows[g.arrows.arrows.length - 1];
    out.shot = { added: g.arrows.arrows.length - before, tag: ball?.tag, small: ball ? ball.mesh.scale.z < 0.5 : false };
    // A pistol, then back to the bow.
    for (let k = 0; k < 4; k++) { r.push(st({ g: 2 })); step(5); }
    out.pistol = { ranged: r.ranged, shown: !!r.model.gunBuilt.get('pistol')?.visible, musketHidden: !r.model.gunBuilt.get('musket')?.visible };
    for (let k = 0; k < 4; k++) { r.push(st({})); step(5); }
    out.bow = { ranged: r.ranged, gunsHidden: [...r.model.gunBuilt.values()].every((x) => !x.visible) };
    return out;
  });
  if (cgres.musket.ranged === 'musket' && cgres.musket.shown && cgres.musket.bowHidden && cgres.reload.phase === 0.5 && cgres.reload.rodOut > 0 && cgres.reloadDone === null && cgres.shot.added === 1 && cgres.shot.tag === 'musket' && cgres.shot.small && cgres.pistol.shown && cgres.pistol.musketHidden && cgres.bow.ranged === 'bow' && cgres.bow.gunsHidden && !cgerr.length) ok(`a partner's gun: their musket replaced the bow, the ramrod came out on reload, their shot arrived as a ball, and the pistol and bow switched over`);
  else fail(`partner's gun: ${JSON.stringify(cgres)} ${cgerr.slice(0, 3).join(' | ')}`);
  await cgpg.close();

  // 22n. Chunky Yakshas (V6 follow-up): with the chunky style a Yaksha has short legs and a big head (its head hit area grows less than the head); classic gives the old body back.
  const ykpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  ykpg.setDefaultTimeout(240000);
  const ykerr = [];
  ykpg.on('pageerror', (e) => ykerr.push(e.message));
  await ykpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await ykpg.goto('http://localhost:5199/?syncload&nointro');
  await ykpg.waitForFunction(() => window.helarrow !== undefined);
  const ykres = await ykpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 0);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.sinceStart = 999;
    const p = g.player.pos;
    const body = (style) => {
      g.settings.characterStyle = style;
      g.applySettings();
      step(2);
      // A Warden: the Grunt, Brute and Thrower wear the goblin raider's model now, which keeps its own shape in either style.
      const e = g.enemies.spawn(3, p.x + 8, p.z + 8, -1, -1);
      g.enemies.makeSentry(e);
      step(10);
      const r = { chunky: e.model.chunky, hip: +e.model.rig.dims.hipHeight.toFixed(3), head: +e.model.rig.head.scale.x.toFixed(2), headHit: +e.headRadius.toFixed(3) };
      g.enemies.despawn(e.id);
      step(2);
      return r;
    };
    return { chunky: body('chunky'), classic: body('classic'), again: body('chunky') };
  });
  if (ykres.chunky.chunky && ykres.chunky.hip < ykres.classic.hip - 0.2 && ykres.chunky.head > 1.3 && ykres.classic.chunky === false && ykres.classic.head === 1 && ykres.chunky.headHit > ykres.classic.headHit && ykres.chunky.headHit < ykres.classic.headHit * 1.3 && ykres.again.chunky && !ykerr.length) ok(`chunky Yakshas: short legs (hips at ${ykres.chunky.hip} against ${ykres.classic.hip}) and a head 1.45 times the size in the chunky style, the old body in classic`);
  else fail(`chunky Yakshas: ${JSON.stringify(ykres)} ${ykerr.slice(0, 3).join(' | ')}`);
  await ykpg.close();

  // 22o. Field battles (W5): raise your standard and both armies form up; he looses, then advances; the two armies fight each other; bring the warlord down and his host routs and pays; break your line and the day is his, and the army needs a rest.
  const btpg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  btpg.setDefaultTimeout(240000);
  const bterr = [];
  btpg.on('pageerror', (e) => bterr.push(e.message));
  await btpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await btpg.goto('http://localhost:5199/?syncload&nointro');
  await btpg.waitForFunction(() => window.helarrow !== undefined);
  const btres = await btpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.player.iFrames = 99; g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 0);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.sinceStart = 999;
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    const b = g.battle, f = b.spot, out = { field: f && [Math.round(f.x), Math.round(f.z)] };
    // Walk up to your standard and raise it.
    const sx = f.x + Math.sin(f.yaw) * (-32 - 6), sz = f.z + Math.cos(f.yaw) * (-32 - 6);
    g.player.spawn(sx + Math.sin(f.yaw) * 1.5, sz + Math.cos(f.yaw) * 1.5, f.yaw);
    g.cam.yaw = f.yaw;
    step(5);
    g.input.press('KeyE'); step(2); g.input.release('KeyE'); step(2);
    out.raised = b.phase;
    out.host = b.enemies.length;
    out.commander = !!b.enemyCommander;
    out.army = g.militia.standing;
    step(60 * 9);
    out.afterDeploy = { phase: b.phase, order: b.enemyOrders };
    step(60 * 9);
    out.afterAdvance = { order: b.enemyOrders };
    // Let the armies fight a while without the hero.
    const shards0 = g.inventory.shards;
    step(60 * 20);
    out.fight = { army: g.militia.standing, foes: b.enemies.filter((e) => e.alive && !e.routed).length, foeMorale: b.foeMorale, yourMorale: b.yourMorale, phase: b.phase, hud: !document.querySelector('.battlebar')?.classList.contains('hidden') };
    // Bring the warlord down: his host routs.
    if (b.phase === 'fight' || b.phase === 'deploy') {
      const c = b.enemyCommander;
      g.enemies.applyDamage(c.id, 1e7, 0, false, new c.pos.constructor(0, 0, 1), g.localId);
      step(10);
    }
    out.won = { phase: b.phase, routed: b.enemies.filter((e) => e.alive && e.routed).length, alive: b.enemies.filter((e) => e.alive).length, fields: [...b.fieldsWon], purse: g.inventory.shards - shards0 };
    step(60 * 7);
    out.after = { phase: b.phase, hud: document.querySelector('.battlebar')?.classList.contains('hidden') };
    // Again, and this time the line breaks.
    b.start();
    step(60 * 9);
    for (const t of g.militia.targets()) g.militia.hurt(t.id, 999);
    g.player.health = 8;
    step(30);
    out.lost = { phase: b.phase, yourMorale: b.yourMorale };
    step(60 * 6);
    out.retry = b.prompt(false, 'E');
    return out;
  });
  if (btres.raised === 'deploy' && btres.host >= 12 && btres.commander && btres.army.able === btres.army.total && btres.army.total >= 8 && btres.afterDeploy.phase === 'fight' && btres.afterDeploy.order === 'volley' && btres.afterAdvance.order === 'advance' && btres.fight.hud && (btres.fight.army.able < btres.fight.army.total || btres.fight.foes < btres.host) && btres.won.phase === 'won' && btres.won.routed >= 1 && btres.won.fields.includes(0) && btres.won.purse > 0 && btres.after.phase === 'idle' && btres.after.hud && btres.lost.phase === 'lost' && btres.retry === 'The army is not ready to march again yet' && !bterr.length) ok(`field battles: ${btres.army.total} against ${btres.host} and their warlord; he loosed then advanced, the armies fought (${btres.fight.army.able}/${btres.army.total} of yours and ${btres.fight.foes}/${btres.host} of his standing), his fall routed ${btres.won.routed} and paid ${btres.won.purse} ◆, and a broken line lost the next`);
  else fail(`field battles: ${JSON.stringify(btres)} ${bterr.slice(0, 3).join(' | ')}`);
  await btpg.close();

  // 23. The newest lands' Yaksha families (X5): a jiangshi rises once, a leshy heals when left alone, a curupira's
  // bite poisons, a kobold bursts when it falls, a div is tougher and shrugs off an ordinary hit.
  const ypg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  ypg.setDefaultTimeout(180000);
  const yerr = [];
  ypg.on('pageerror', (e) => yerr.push(e.message));
  await ypg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await ypg.goto('http://localhost:5199/?syncload&nointro');
  await ypg.waitForFunction(() => window.helarrow !== undefined);
  const yres = {};
  for (const zone of [15, 16, 17, 18, 19]) {
    yres[zone] = await ypg.evaluate((zone) => {
      const g = window.helarrow;
      g.renderer.setAnimationLoop(null);
      const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
      g.startGame('campaign', zone);
      for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
      const V = g.player.pos.constructor;
      const p = g.player.pos;
      const e = g.enemies.spawn(0, p.x, p.z + 9, -1, -1);
      g.enemies.makeSentry(e);
      step(70);
      const fam = e.family?.id;
      if (zone === 15) {
        g.enemies.applyDamage(e.id, 99999, 0, false, new V(0, 0, 1), g.localId);
        const rose = e.alive && e.risen;
        g.enemies.applyDamage(e.id, 99999, 0, false, new V(0, 0, 1), g.localId);
        return { fam, ok: rose && !e.alive };
      }
      if (zone === 16) { e.hp = e.maxHp * 0.5; e.hurtAt = -99; const h0 = e.hp; step(60); return { fam, ok: e.hp > h0 }; }
      if (zone === 17) {
        g.player.iFrames = 0;
        const h0 = g.player.health;
        let lo = h0;
        g.enemies.poison.push({ id: g.localId, left: 3, t: 1, from: e.pos.clone() });
        for (let i = 0; i < 240; i++) { g.player.iFrames = 0; step(1); lo = Math.min(lo, g.player.health); }
        return { fam, ok: h0 - lo > 0 };
      }
      if (zone === 18) { g.enemies.applyDamage(e.id, 99999, 0, true, new V(0, 0, 1), g.localId); step(2); return { fam, ok: (g.enemies.hazards.list?.length ?? 0) > 0 }; }
      e.setState(1);
      g.enemies.applyDamage(e.id, 40, 0, true, new V(0, 0, 1), g.localId);
      return { fam, ok: e.state !== 6 && e.maxHp > 100 };
    }, zone);
  }
  const yok = Object.values(yres).every((r) => r.ok) && ['jiangshi', 'leshy', 'curupira', 'kobold', 'div'].every((f, i) => yres[15 + i].fam === f);
  if (yok && !yerr.length) ok('new families: a jiangshi rose once, a leshy healed, a curupira poisoned, a kobold burst and a div shrugged off a blow');
  else fail(`new families: ${JSON.stringify(yres)} ${yerr.slice(0, 3).join(' | ')}`);
  await ypg.close();

  // 24. Heroes of the newest lands (X6): twenty heroes in the wardrobe, a face detail chosen there is drawn, and
  // Lan Ying waits in the Middle Kingdom's city with her recruiting mission.
  const hpg = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  hpg.setDefaultTimeout(180000);
  const herr = [];
  hpg.on('pageerror', (e) => herr.push(e.message));
  await hpg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await hpg.goto('http://localhost:5199/?syncload&nointro');
  await hpg.waitForFunction(() => window.helarrow !== undefined);
  const hres = await hpg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.menu.show('wardrobe');
    const heroes = document.querySelectorAll('.hero-grid > *').length;
    const faceSel = [...document.querySelectorAll('.wardrobe select')].find((s) => [...s.options].some((o) => o.value === 'tattoo'));
    g.startGame('campaign', 15);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    g.player.model.applyLook({ ...g.settings.look, face: 'paint' });
    const marks = g.player.model.faceMarks.length;
    const npc = g.missions.npcs?.find?.((n) => n.def?.id === 'lanying' || n.id === 'lanying');
    return { heroes, face: !!faceSel, marks, npc: !!npc };
  });
  // Only the heroes with a full 3D model are offered now (Kumara, Elowen, Arun), with no style options; a face
  // detail is still drawn on the figure built in code (the newest lands' heroes live on as allies).
  if (hres.heroes === 4 && !hres.face && hres.marks > 0 && !herr.length) ok(`new heroes: ${hres.heroes} model heroes in the wardrobe, a face detail drawn on a built figure (${hres.marks} marks)${hres.npc ? ', Lan Ying waiting in the city' : ''}`);
  else fail(`new heroes: ${JSON.stringify(hres)} ${herr.slice(0, 3).join(' | ')}`);
  await hpg.close();

  // 25. Trades (X7): woodcutters at work outside a Birch Kingdom village, gone indoors when a Yaksha comes near.
  const tpg2 = await browser.newPage({ viewport: { width: 960, height: 540 } });
  tpg2.setDefaultTimeout(180000);
  const terr2 = [];
  tpg2.on('pageerror', (e) => terr2.push(e.message));
  await tpg2.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await tpg2.goto('http://localhost:5199/?syncload&nointro');
  await tpg2.waitForFunction(() => window.helarrow !== undefined);
  const tres2 = await tpg2.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 16);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    const s = g.trades.list[0];
    const V = g.player.pos.constructor;
    const cam = new V(s.x + 20, g.world.heightAt(s.x, s.z) + 3, s.z + 20);
    g.trades.update(0, cam);
    const working = g.trades.out;
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    g.enemies.spawn(0, s.x + 4, s.z + 4, -1, -1);
    for (let i = 0; i < 25; i++) g.trades.update(1 / 60, cam);
    return { sites: g.trades.list.length, job: s.job, working, hiding: g.trades.out };
  });
  if (tres2.sites >= 2 && tres2.working > 0 && tres2.hiding === 0 && !terr2.length) ok(`trades: ${tres2.sites} sites; ${tres2.working} ${tres2.job === 'chop' ? 'woodcutters' : 'workers'} at work, indoors when a Yaksha came near`);
  else fail(`trades: ${JSON.stringify(tres2)} ${terr2.slice(0, 3).join(' | ')}`);
  await tpg2.close();

  // 26. Props (X8): Yamato's square, villages and houses set with props; an oil jar sets a Yaksha burning, a crate breaks open for shards.
  const ppg = await browser.newPage({ viewport: { width: 960, height: 540 } });
  ppg.setDefaultTimeout(180000);
  const perr = [];
  ppg.on('pageerror', (e) => perr.push(e.message));
  await ppg.addInitScript(() => { localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false })); localStorage.setItem('helarrow.tutorialDone.v1', '1'); localStorage.setItem('helarrow.introSeen.v1', '1'); });
  await ppg.goto('http://localhost:5199/?syncload&nointro');
  await ppg.waitForFunction(() => window.helarrow !== undefined);
  const pres = await ppg.evaluate(() => {
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const step = (n) => { for (let i = 0; i < n; i++) { g.update(1 / 60); g.input.endFrame(); } };
    g.startGame('campaign', 4);
    for (let k = 0; k < 6; k++) { g.cutscene.abort(); step(30); }
    const list = g.props.list;
    const kinds = new Set(list.map((p) => p.kind));
    const V = g.player.pos.constructor;
    for (const e of [...g.enemies.enemies.values()]) g.enemies.despawn(e.id);
    const ji = list.findIndex((p) => p.kind === 'jar');
    const jar = list[ji].pos;
    const e = g.enemies.spawn(0, jar.x + 1, jar.z + 1, -1, -1);
    step(80);
    const hp0 = e.hp;
    e.pos.set(jar.x + 1, jar.y, jar.z + 1);
    g.props.hit(new V(jar.x, jar.y + 0.5, jar.z));
    const fire = g.props.active.length;
    step(90);
    const crate = list.find((p) => p.kind === 'crate');
    const s0 = g.inventory.shards;
    g.props.hit(new V(crate.pos.x, crate.pos.y + 0.5, crate.pos.z));
    return { n: list.length, kinds: kinds.size, fire, burnt: hp0 - e.hp, loot: g.inventory.shards - s0, spent: g.props.list[ji].spent };
  });
  if (pres.n > 20 && pres.kinds >= 5 && pres.fire === 1 && pres.burnt > 10 && pres.loot > 0 && pres.spent && !perr.length) ok(`props: ${pres.n} props of ${pres.kinds} kinds; an oil jar burnt a Yaksha for ${Math.round(pres.burnt)}, a crate held ${pres.loot} shards`);
  else fail(`props: ${JSON.stringify(pres)} ${perr.slice(0, 3).join(' | ')}`);
  await ppg.close();
} catch (e) {
  fail(String(e?.stack ?? e));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
