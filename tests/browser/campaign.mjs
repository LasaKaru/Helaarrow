/**
 * Campaign bot (I4, real Chromium + WebGL2): starts a new game in save slot 1
 * and plays all 45 levels, from Level 1 to the last page, the way a player
 * would. It completes every checkpoint through the game's own systems (talk,
 * travel, banishes, banners, wardens, trials, missions, viewpoints, the
 * colossus, assassinations), skips cutscenes, answers story choices, and goes
 * on to the next level with the Level Complete card's own "Next level" button,
 * which travels to the next land. For every level it checks: the level started
 * with its banner, each checkpoint was announced, the card appeared with stars,
 * the record was saved; and it measures the time, the frames and memory.
 *
 * Usage: npm run test:campaign      (REPORT=dir writes campaign.json and campaign.md there;
 *                                     SHOTS=dir saves a screenshot of every Level Complete card)
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';

const report = process.env.REPORT || 'test-results';
const shots = process.env.SHOTS;
const server = await createServer({ server: { port: 5197, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'],
});
let failed = 0;
// Every check line also goes into the JSON report, for the QA dashboard (Q1).
const lines = [];
const fail = (msg) => { failed++; lines.push(`✗ ${msg}`); console.error('✗', msg); };
const ok = (msg) => { lines.push(`✓ ${msg}`); console.log('✓', msg); };
const t0 = Date.now();
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.setDefaultTimeout(0);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.text().startsWith('[bot] ')) console.log(m.text().slice(6)); });
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false, telemetryAsked: true, autoTune: false }));
    localStorage.setItem('helarrow.introSeen.v1', '1');
    localStorage.setItem('helarrow.tutorialDone.v1', '1');
  });
  await page.goto('http://localhost:5197/?syncload');
  await page.waitForFunction(() => window.helarrow !== undefined);
  await page.exposeFunction('botShot', async (name) => { if (shots) await page.screenshot({ path: path.join(shots, `${name}.png`) }); });

  const result = await page.evaluate(async () => {
    const { CHAPTERS } = await import('/shared/story.ts');
    const { LEVELS, totalStars } = await import('/shared/levels.ts');
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    const say = (s) => console.log(`[bot] ${s}`);
    let scenes = 0, choices = 0, frames = 0;
    const step = (n) => {
      for (let i = 0; i < n; i++) {
        g.update(1 / 60);
        g.input.endFrame();
        frames++;
        if (g.cutscene.active && g.cutscene.skipT < 0) { g.cutscene.skipT = 0; scenes++; }
        if (g.choicePanel?.open) { g.choicePanel.pick(0); choices++; }
      }
    };
    const killAll = (except) => { for (const e of [...g.enemies.enemies.values()]) if (e.alive && e !== except) g.damageEnemy(e.id, 1e6, 9, false, new e.pos.constructor(0, 0, 1)); };
    const heap = () => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576);

    // Watch the level flow the player sees (H9): banners, checkpoints and the Level Complete card.
    const host = g.levels.host;
    const seen = { banners: [], checkpoints: [], cards: [] };
    const wrap = (name, fn) => { const orig = host[name].bind(host); host[name] = (...a) => { fn(...a); return orig(...a); }; };
    wrap('banner', (title) => seen.banners.push(title));
    wrap('checkpoint', (label) => seen.checkpoints.push(label));
    wrap('showCard', (card) => seen.cards.push({ n: card.level.n, stars: card.stars, seconds: Math.round(card.seconds), next: card.next, milestone: card.milestone, reward: card.reward }));

    const levels = [];
    let current = null;
    // Counted from just before the level is entered: its banner and first checkpoint can come at once.
    const begin = () => {
      current = { zone: g.zone.id, started: performance.now(), frames, heap: heap(), banners: seen.banners.length, checkpoints: seen.checkpoints.length, travel: 0 };
    };
    const travel = (zone) => {
      const s = performance.now();
      g.saveNow(true);
      g.startGame('campaign', zone, false, g.slot);
      step(20);
      if (current) current.travel += performance.now() - s;
    };
    // A brand-new game in slot 1, as from the title screen.
    begin();
    g.menu.actions.newGame(0, 0);
    step(30);

    for (let guard = 0; guard < 900 && !g.story.complete; guard++) {
      // The Level Complete card: record the level, then press "Next level" (it travels by itself).
      if (g.levelCard.open) {
        const card = seen.cards.at(-1);
        const ch = CHAPTERS[card.n - 1];
        const rec = g.levels.records[ch.id];
        levels.push({
          n: card.n, id: ch.id, zone: current?.zone, stars: card.stars, record: rec?.stars ?? 0, gameSeconds: card.seconds,
          ms: Math.round(performance.now() - current.started), travelMs: Math.round(current.travel), frames: frames - current.frames,
          heapMB: heap(), heapDeltaMB: heap() - current.heap,
          started: seen.banners.slice(current.banners).some((b) => b.startsWith('LEVEL ')),
          checkpoints: seen.checkpoints.length - current.checkpoints, steps: ch.steps.length,
          milestone: card.milestone, draws: g.renderer.info.render.calls, geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures,
        });
        say(`Level ${card.n} ${ch.id}: ${'★'.repeat(card.stars)} in ${levels.at(-1).ms} ms`);
        await window.botShot?.(`level-${String(card.n).padStart(2, '0')}`);
        begin();
        const next = document.querySelector('.level-card .btn.primary');
        if (next) next.click();
        else document.querySelector('.level-card button')?.click();
        step(30);
        continue;
      }
      const p = g.story.progress;
      const ch = CHAPTERS[p.chapter];
      const goal = ch.steps[p.step].goal;
      const before = `${p.chapter}:${p.step}`;
      const want = goal.kind === 'zone' ? goal.zone : ch.zone;
      if (g.zone.id !== want) travel(want);
      // Still on this step? (Once it finishes, the next chapter can start inside the same frames: leave its enemies alone.)
      const here = () => `${g.story.progress.chapter}:${g.story.progress.step}` === before;
      g.player.health = g.player.maxHealth;
      switch (goal.kind) {
        case 'zone': break;
        case 'reach': g.player.spawn(goal.x, goal.z, 0); break;
        case 'talk': {
          const n = g.missions.npcs.find((x) => x.def.id === goal.npc);
          if (!n) return { error: `no NPC ${goal.npc} in zone ${g.zone.id}`, levels };
          g.missions.away.delete(goal.npc);
          g.player.spawn(n.def.pos[0] + 1, n.def.pos[1] + 1, 0);
          step(2);
          // As a player would: talk once the cutscene is over (the game takes no input during one), and press only to open
          // the talk (a second press while it is open accepts the mission and closes it before the story can count it).
          for (let k = 0; k < 300 && (g.cutscene.active || g.story.busy); k++) step(2);
          if (g.missions.talkingTo?.def.id !== goal.npc) g.missions.interact(true, 'E');
          break;
        }
        case 'viewpoint': {
          const v = g.world.city.viewpoints.find((x) => x.name === goal.name);
          if (v) g.player.spawn(v.pos.x, v.pos.z, 0);
          g.stealth.synced.add(goal.name);
          break;
        }
        case 'count': for (let i = p.count; i < goal.count; i++) g.story.onEvent(goal.stat); break;
        case 'banish': for (let i = p.count; i < goal.count; i++) g.story.onBanish(); break;
        case 'level': for (let k = 0; k < 200 && g.progression.level(g.settings.hero) < goal.level; k++) g.gainXp(5000); break;
        case 'mission': {
          const run = g.missions.runs.get(goal.id);
          if (run && run.status !== 'done') g.missions.complete(run);
          break;
        }
        case 'missions': {
          for (const run of [...g.missions.runs.values()]) {
            if (`${g.story.progress.chapter}:${g.story.progress.step}` !== before) break;
            if (run.status !== 'done') { g.missions.complete(run); step(2); }
          }
          break;
        }
        case 'banners': for (const s of g.siege.sites.slice(0, goal.count)) s.state = 2; break;
        case 'warden': g.siege.phase = 'victory'; break;
        case 'colossus': {
          // Break its three seals, as arrows would.
          if (!g.colossus.active) g.colossus.start(g.player.pos);
          step(10);
          g.colossus.seals.forEach((s, i) => { s.hp = 0; g.colossus.breakSeal(i, s.mesh.getWorldPosition(new g.player.pos.constructor())); });
          break;
        }
        case 'trial': {
          g.player.spawn(goal.x, goal.z, 0);
          for (let k = 0; k < 400 && !g.trial.done(`${ch.id}:${p.step}`) && here(); k++) { step(4); if (here()) killAll(null); }
          break;
        }
        case 'assassinate': {
          g.player.spawn(goal.x + 6, goal.z + 6, 0);
          for (let k = 0; k < 400 && !g.contracts.isDone(`${ch.id}:${p.step}`) && here(); k++) {
            step(4);
            if (!here()) break;
            const t = g.contracts.target;
            killAll(t);
            if (t?.alive) g.damageEnemy(t.id, 400, 9, false, new t.pos.constructor(0, 0, 1));
          }
          break;
        }
        default: return { error: `unhandled goal ${goal.kind}`, levels };
      }
      for (let k = 0; k < 90 && `${g.story.progress.chapter}:${g.story.progress.step}` === before && !g.levelCard.open; k++) step(2);
      const now = `${g.story.progress.chapter}:${g.story.progress.step}`;
      if (now === before && !g.levelCard.open) return { error: `stuck on level ${p.chapter + 1} (${ch.id}) step ${p.step + 1} (${goal.kind})`, levels };
    }
    // The last card (the end of the story), if it is still up.
    for (let k = 0; k < 120 && !g.levelCard.open && levels.length < LEVELS.length; k++) step(2);
    if (g.levelCard.open && levels.length < LEVELS.length) {
      const card = seen.cards.at(-1);
      const ch = CHAPTERS[card.n - 1];
      levels.push({ n: card.n, id: ch.id, zone: g.zone.id, stars: card.stars, record: g.levels.records[ch.id]?.stars ?? 0, gameSeconds: card.seconds, ms: Math.round(performance.now() - current.started), travelMs: Math.round(current.travel), frames: frames - current.frames, heapMB: heap(), heapDeltaMB: heap() - current.heap, started: seen.banners.slice(current.banners).some((b) => b.startsWith('LEVEL ')), checkpoints: seen.checkpoints.length - current.checkpoints, steps: ch.steps.length, milestone: card.milestone, draws: g.renderer.info.render.calls, geometries: g.renderer.info.memory.geometries, textures: g.renderer.info.memory.textures, last: !card.next });
      say(`Level ${card.n} ${ch.id}: ${'★'.repeat(card.stars)}, the end`);
      await window.botShot?.(`level-${String(card.n).padStart(2, '0')}`);
      document.querySelector('.level-card button')?.click();
      step(30);
    }
    return {
      levels, scenes, choices, complete: g.story.complete, expected: LEVELS.length,
      stars: totalStars(g.levels.records), chests: g.levels.chests, shards: g.inventory.shards,
      paused: [...(g.guard?.disabled ?? [])], state: g.state,
    };
  });

  const secs = Math.round((Date.now() - t0) / 1000);
  if (result.error) fail(`${result.error} (after ${result.levels.length} levels)`);
  const L = result.levels;
  if (!result.error) {
    if (result.complete && L.length === result.expected) ok(`all ${L.length} levels played in ${secs} s (${result.scenes} cutscenes skipped, ${result.choices} choices)`);
    else fail(`played ${L.length}/${result.expected} levels, story complete: ${result.complete}`);
    const order = L.every((l, i) => l.n === i + 1);
    order ? ok('levels in order 1…' + L.length) : fail(`levels out of order: ${L.map((l) => l.n).join(',')}`);
    const unstarted = L.filter((l) => !l.started && l.n > 1);
    unstarted.length ? fail(`no LEVEL banner for levels ${unstarted.map((l) => l.n).join(', ')}`) : ok('every level announced its start');
    const fewCps = L.filter((l) => l.checkpoints < l.steps - 1);
    fewCps.length ? fail(`missing checkpoints in levels ${fewCps.map((l) => `${l.n} (${l.checkpoints}/${l.steps - 1})`).join(', ')}`) : ok(`every checkpoint announced (${L.reduce((s, l) => s + l.checkpoints, 0)} in all)`);
    const noStars = L.filter((l) => l.stars < 1 || l.record < l.stars);
    noStars.length ? fail(`levels without saved stars: ${noStars.map((l) => l.n).join(', ')}`) : ok(`stars saved for every level: ${result.stars} ★, ${result.chests} star chests, ${L.filter((l) => l.milestone).length} milestones`);
    if (result.paused.length) fail(`background systems paused after errors: ${result.paused.join(', ')}`);
  }
  errors.length ? fail(`page errors:\n${[...new Set(errors)].slice(0, 10).join('\n')}`) : ok('no page errors');

  // Report.
  fs.mkdirSync(report, { recursive: true });
  fs.writeFileSync(path.join(report, 'campaign.json'), JSON.stringify({ ok: failed === 0, when: new Date().toISOString(), lines, ...result, seconds: secs, errors }, null, 1));
  const rows = L.map((l) => `| ${l.n} | ${l.id} | ${'★'.repeat(l.stars)} | ${l.checkpoints}/${l.steps} | ${(l.ms / 1000).toFixed(1)} s | ${(l.travelMs / 1000).toFixed(1)} s | ${l.heapMB} MB (${l.heapDeltaMB >= 0 ? '+' : ''}${l.heapDeltaMB}) | ${l.geometries} / ${l.textures} | ${l.milestone ? '🏅' : ''} |`);
  fs.writeFileSync(path.join(report, 'campaign.md'), [
    `# Campaign bot (${new Date().toISOString().slice(0, 16)})`, '',
    `${L.length}/${result.expected} levels · ${result.stars ?? 0} ★ · ${secs} s · ${errors.length} page errors · ${result.error ? `**${result.error}**` : 'complete'}`, '',
    '| Level | Chapter | Stars | Checkpoints | Bot time | Travel | JS heap | Geometries / textures | Milestone |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |', ...rows, '',
  ].join('\n'));
  console.log(`report: ${path.join(report, 'campaign.md')}`);
} catch (e) {
  fail(String(e?.stack ?? e));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
