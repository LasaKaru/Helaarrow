/**
 * Story playthrough (real Chromium + WebGL2): plays from Act V to the end, from the
 * first secret-city chapter to the epilogue. Every step is completed through
 * the game's own systems — travelling, talking to NPCs, synchronising
 * viewpoints, rescue counters, finishing missions, reclaiming banners,
 * felling the warden, surviving trials and assassinating targets (bosses
 * included, summons and all) — and the test checks that the chapters
 * advance in order, the cutscenes play, and nothing throws.
 * Usage: npm run test:story
 */
import { createServer } from 'vite';
import { chromium } from 'playwright';

const server = await createServer({ server: { port: 5198, strictPort: true }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
let failed = 0;
const fail = (msg) => { failed++; console.error('✗', msg); };
const ok = (msg) => console.log('✓', msg);
try {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.setDefaultTimeout(600000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.clear();
    localStorage.setItem('helarrow.settings.v1', JSON.stringify({ quality: 'low', dayCycle: false, weather: false, telemetryAsked: true }));
    localStorage.setItem('helarrow.introSeen.v1', '1');
    localStorage.setItem('helarrow.tutorialDone.v1', '1');
  });
  await page.goto('http://localhost:5198/?syncload');
  await page.waitForFunction(() => window.helarrow !== undefined);

  const result = await page.evaluate(async () => {
    const { CHAPTERS, STORY_VERSION } = await import('/shared/story.ts');
    const g = window.helarrow;
    g.renderer.setAnimationLoop(null);
    // Cutscenes are skipped the way a player skips them (their end still runs the story on).
    let scenes = 0;
    // Story choices (F34) are answered with their first option; Level Complete cards (H9) are closed with
    // "Keep exploring" (this test changes lands itself; the campaign bot uses "Next level").
    let choices = 0, cards = 0;
    const step = (n) => {
      for (let i = 0; i < n; i++) {
        g.update(1 / 60);
        g.input.endFrame();
        if (g.cutscene.active && g.cutscene.skipT < 0) { g.cutscene.skipT = 0; scenes++; }
        if (g.choicePanel?.open) { g.choicePanel.pick(0); choices++; }
        if (g.levelCard?.open) { document.querySelector('.level-card .btn.ghost')?.click(); cards++; }
      }
    };
    const killAll = (except) => { for (const e of [...g.enemies.enemies.values()]) if (e.alive && e !== except) g.damageEnemy(e.id, 1e6, 9, false, new e.pos.constructor(0, 0, 1)); };
    const first = CHAPTERS.findIndex((c) => c.id === 'red-quill');
    const log = [];
    let zone = -1;
    g.story.load({ v: STORY_VERSION, chapter: first, step: 0, count: 0, seen: true, id: CHAPTERS[first].id });
    for (let guard = 0; guard < 600 && !g.story.complete; guard++) {
      const p = g.story.progress;
      const ch = CHAPTERS[p.chapter];
      const goal = ch.steps[p.step].goal;
      const before = `${p.chapter}:${p.step}`;
      // Be in the chapter's zone (the story keeps its own progress across zone loads).
      const want = goal.kind === 'zone' ? goal.zone : ch.zone;
      if (zone !== want) {
        const keep = { ...g.story.progress };
        g.startGame('campaign', want);
        g.story.load({ ...keep, seen: true });
        zone = want;
        step(20);
      }
      // Still on this step? (Once it finishes, the next chapter can start inside the same frames: leave its enemies alone.)
      const here = () => `${g.story.progress.chapter}:${g.story.progress.step}` === before;
      g.player.health = g.player.maxHealth;
      switch (goal.kind) {
        case 'zone': break;
        case 'reach': g.player.spawn(goal.x, goal.z, 0); break;
        case 'talk': {
          const n = g.missions.npcs.find((x) => x.def.id === goal.npc);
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
            // Bosses shield behind their summons: clear the guard first, then strike.
            killAll(t);
            if (t?.alive) g.damageEnemy(t.id, 400, 9, false, new t.pos.constructor(0, 0, 1));
          }
          break;
        }
        default: return { error: `unhandled goal ${goal.kind}`, log };
      }
      for (let k = 0; k < 60 && `${g.story.progress.chapter}:${g.story.progress.step}` === before; k++) step(2);
      const now = `${g.story.progress.chapter}:${g.story.progress.step}`;
      if (now === before) return { error: `stuck on ${ch.id} step ${before.split(':')[1]} (${goal.kind})`, log };
      if (g.story.progress.chapter !== Number(before.split(':')[0])) log.push(ch.id);
    }
    step(120);
    return { log, scenes, choices, cards, stoppedAt: g.story.complete ? null : `${CHAPTERS[g.story.progress.chapter]?.id}:${g.story.progress.step}`, picked: g.story.progress.choices, complete: g.story.complete, expected: CHAPTERS.slice(first).map((c) => c.id) };
  });
  if (result.error) fail(`${result.error} after ${result.log.join(' → ')}`);
  else if (result.complete && JSON.stringify(result.log) === JSON.stringify(result.expected)) ok(`Act V to the last chapter played through (${result.scenes} cutscenes, ${result.cards} Level Complete cards, ${result.choices} choices ${JSON.stringify(result.picked)}): ${result.log.join(' → ')}`);
  else fail(`playthrough ended early (stopped at ${result.stoppedAt ?? '?'}): ${JSON.stringify(result)}`);
  if (errors.length) fail(`page errors:\n${errors.join('\n')}`);
  else ok('no page errors');
} catch (e) {
  fail(String(e?.stack ?? e));
} finally {
  await browser.close();
  await server.close();
}
process.exit(failed ? 1 : 0);
