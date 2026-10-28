import { describe, expect, it, vi } from 'vitest';
import { CHAPTERS, STORY_VERSION, type Cutscene } from '../shared/story';
import { briefingScene, championClaimedScene, championScene, checkpointScene, cinematize, missionDoneScene, missionStartScene, flyoverScene, nameCard, recapScene, speakerRole, stepTarget, victoryScene, villainScene, wardenRevealScene } from '../shared/scenes';
import { ZONES } from '../shared/zones';
import { CHAMPIONS } from '../shared/champions';
import { VILLAINS, phasesFor } from '../shared/villains';
import { Story, type StoryHost } from '../src/game/Story';
import { MISSIONS } from '../shared/missions';
import { ZoneId } from '../shared/terrain';
import { lineSeconds } from '../shared/cinema';

const all: { id: string; kind: 'intro' | 'outro'; sc: Cutscene; out: Cutscene }[] = [];
CHAPTERS.forEach((ch, i) => {
  const first = i === 0 || CHAPTERS[i - 1].act !== ch.act;
  all.push({ id: ch.id, kind: 'intro', sc: ch.intro, out: cinematize(ch.intro, { kind: 'intro', chapter: ch, firstOfAct: first }) });
  if (ch.outro) all.push({ id: ch.id, kind: 'outro', sc: ch.outro, out: cinematize(ch.outro, { kind: 'outro', chapter: ch }) });
});

describe('staged chapter scenes (J2)', () => {
  it('knows who is speaking', () => {
    expect(speakerRole('Ranger Dissanayake', ZoneId.Yala).role).toBe('npc');
    expect(speakerRole('Kumari the Tracker', ZoneId.Yala).role).toBe('npc');
    expect(speakerRole('Lunu Yakinni, the Salt Witch', ZoneId.Yala).role).toBe('boss');
    expect(speakerRole('Lord Ashgrave', ZoneId.Meadows).role).toBe('figure');
    expect(speakerRole('Tomoe', ZoneId.Meadows).role).toBe('figure');
    expect(speakerRole('The Scribe', ZoneId.Meadows).role).toBe('narrator');
  });

  it('keeps every line, in order, with the time it had', () => {
    for (const { id, kind, sc, out } of all) {
      const before = sc.shots.flatMap((s) => (s.lines ?? []).map((l) => ({ l, per: s.dur / (s.lines?.length ?? 1) })));
      const after = out.shots.flatMap((s) => (s.lines ?? []).map((l) => ({ l, per: s.dur / (s.lines?.length ?? 1) })));
      expect(after.map((x) => x.l), `${id} ${kind}`).toEqual(before.map((x) => x.l));
      after.forEach((x, i) => expect(x.per, `${id} ${kind} line ${i}`).toBeCloseTo(before[i].per, 6));
    }
  });

  it('every framing points at someone in the cast', () => {
    for (const { id, kind, out } of all) {
      const ids = new Set((out.cast ?? []).map((c) => c.id));
      for (const s of out.shots) {
        for (const ref of [s.frame?.a, typeof s.frame?.b === 'string' ? s.frame.b : undefined]) {
          if (!ref || ref.startsWith('@')) continue;
          expect(ids.has(ref), `${id} ${kind}: ${ref}`).toBe(true);
        }
        for (const a of s.act ?? []) expect(ids.has(a.id), `${id} ${kind}: act ${a.id}`).toBe(true);
        expect(s.dur, `${id} ${kind}`).toBeGreaterThan(0);
      }
    }
  });

  it('quest-givers play themselves, at their own spot', () => {
    let staged = 0;
    for (const { out } of all) {
      for (const c of out.cast ?? []) {
        if (c.kind !== 'npc' || !c.npc) continue;
        expect(MISSIONS[out.zone].npcs.some((n) => n.id === c.npc)).toBe(true);
        staged++;
      }
    }
    expect(staged).toBeGreaterThan(30);
  });

  it('talk scenes become dialogue: a hero, a walk-up and cuts on the speaker', () => {
    const s = all.find((x) => x.id === 'leopard-country' && x.kind === 'intro')!.out;
    expect(s.cast?.map((c) => c.id)).toEqual(['hero', 'ranger-dissanayake']);
    expect(s.anchored).toBe(false);
    expect(s.shots[0].frame).toBeUndefined();
    expect(s.shots[1].frame?.kind).toBe('two');
    expect(s.shots[1].act?.[0].walkTo).toBeDefined();
    expect(s.shots[2].frame?.a).toBe('@speaker');
  });

  it('a Warden who speaks looms in with a roar', () => {
    const s = all.find((x) => x.id === 'dry-waterholes' && x.kind === 'outro')!.out;
    const roar = s.shots.find((x) => x.lines?.[0].speaker === 'Lunu Yakinni, the Salt Witch')!;
    // Over a landmark shot: the Warden stands where the authored camera looks.
    const w = s.cast?.find((c) => c.kind === 'warden');
    expect(w?.abs).toBe(true);
    expect(w?.at).toEqual([roar.look![0], roar.look![2]]);
    expect(roar.act?.some((a) => a.id === w!.id && a.pose === 'roar')).toBe(true);
    expect(roar.cue).toBe('roar');
    expect(s.music).toBe('tension');
  });

  it('a Warden who speaks in a conversation is framed from below', () => {
    let n = 0;
    for (const { out } of all) {
      for (const sh of out.shots) {
        const sp = sh.lines?.[0]?.speaker;
        if (!sh.frame || !sp || speakerRole(sp, out.zone).role !== 'boss') continue;
        expect(sh.frame.kind).toBe('low');
        n++;
      }
    }
    expect(n).toBeGreaterThan(0);
  });

  it('acts open on their title card; Warden chapters close on the hero', () => {
    const cards = all.filter((x) => x.kind === 'intro' && x.out.shots[0].card).length;
    expect(cards).toBe(new Set(CHAPTERS.map((c) => c.act)).size);
    const warden = all.filter((x) => x.kind === 'outro' && CHAPTERS.find((c) => c.id === x.id)!.steps.at(-1)!.goal.kind === 'warden');
    expect(warden.length).toBeGreaterThan(5);
    for (const w of warden) expect(w.out.shots.at(-1)!.act?.[0].pose).toBe('cheer');
  });
});

describe('checkpoint scenes (J3)', () => {
  it('every checkpoint in the campaign gets a short, valid scene (or none)', () => {
    let scenes = 0, reveals = 0;
    for (const ch of CHAPTERS) {
      for (let i = 0; i < ch.steps.length - 1; i++) {
        const done = ch.steps[i], next = ch.steps[i + 1];
        const target = stepTarget(next, ch.zone);
        const here = stepTarget(done, ch.zone) ?? [0, 0];
        const sc = checkpointScene(done, next, { zone: ch.zone, hero: [here[0] + 3, here[1] + 3], heroYaw: 0, target });
        if (!sc) continue;
        scenes++;
        const ids = new Set(sc.cast!.map((c) => c.id));
        const total = sc.shots.reduce((a, s) => a + s.dur, 0);
        expect(total, `${ch.id} step ${i}`).toBeLessThan(7.5);
        for (const s of sc.shots) {
          expect(ids.has(s.frame!.a), `${ch.id} step ${i}`).toBe(true);
          for (const a of s.act ?? []) expect(ids.has(a.id)).toBe(true);
        }
        const reveal = sc.shots.find((s) => s.card);
        if (reveal) {
          reveals++;
          expect(reveal.card!.title).toBe(next.text);
          expect(reveal.frame!.kind).toBe('reveal');
        }
        if (next.goal.kind === 'zone') expect(reveal).toBeUndefined();
        if (done.goal.kind === 'talk' && MISSIONS[ch.zone].npcs.some((n) => n.id === (done.goal as { npc: string }).npc)) expect(ids.has('npc')).toBe(true);
      }
    }
    expect(scenes).toBeGreaterThan(80);
    expect(reveals).toBeGreaterThan(50);
  });

  it('nothing to show: no scene', () => {
    const level = { text: 'Reach hero level 9', goal: { kind: 'level' as const, level: 9 } };
    expect(checkpointScene(level, level, { zone: ZoneId.Meadows, hero: [0, 0], heroYaw: 0, target: null })).toBeNull();
  });

  it('the story waits for the checkpoint scene, then shows the checkpoint banner', () => {
    const ch = CHAPTERS.find((c) => c.steps.length > 2 && c.steps[0].goal.kind === 'talk')!;
    const npc = (ch.steps[0].goal as { npc: string }).npc;
    let finish: (() => void) | null = null;
    const stepDone = vi.fn();
    const h = {
      zoneId: () => ch.zone, playerPos: () => ({ x: 0, y: 0, z: 0 }), captured: () => 0, victory: () => false, missionDone: () => false,
      talkingTo: () => npc, colossusFelled: () => false, play: vi.fn(), banner: vi.fn(), toast: vi.fn(), reward: vi.fn(), save: vi.fn(),
      level: () => 1, missionsDone: () => 0, trialDone: () => false, trialStatus: () => null, synced: () => false, contractDone: () => false, contractPos: () => null,
      stepDone, checkpoint: vi.fn((_c: unknown, _s: number, done: () => void) => { finish = done; return true; }), sceneActive: () => finish !== null,
    } as unknown as StoryHost;
    const story = new Story(h);
    story.load({ v: STORY_VERSION, chapter: CHAPTERS.indexOf(ch), step: 0, count: 0, seen: true, id: ch.id });
    story.update();
    expect(story.progress.step).toBe(1);
    expect(stepDone).not.toHaveBeenCalled();
    story.update();
    expect(story.progress.step).toBe(1);
    finish!();
    expect(stepDone).toHaveBeenCalledTimes(1);
  });

  it('a checkpoint scene cut short still announces its checkpoint, once', () => {
    const ch = CHAPTERS.find((c) => c.steps.length > 2 && c.steps[0].goal.kind === 'talk')!;
    const npc = (ch.steps[0].goal as { npc: string }).npc;
    let playing = false;
    let finish: (() => void) | null = null;
    const stepDone = vi.fn();
    const h = {
      zoneId: () => ch.zone, playerPos: () => ({ x: 0, y: 0, z: 0 }), captured: () => 0, victory: () => false, missionDone: () => false,
      talkingTo: () => npc, colossusFelled: () => false, play: vi.fn(), banner: vi.fn(), toast: vi.fn(), reward: vi.fn(), save: vi.fn(),
      level: () => 1, missionsDone: () => 0, trialDone: () => false, trialStatus: () => null, synced: () => false, contractDone: () => false, contractPos: () => null,
      stepDone, checkpoint: vi.fn((_c: unknown, _s: number, done: () => void) => { finish = done; playing = true; return true; }), sceneActive: () => playing,
    } as unknown as StoryHost;
    const story = new Story(h);
    story.load({ v: STORY_VERSION, chapter: CHAPTERS.indexOf(ch), step: 0, count: 0, seen: true, id: ch.id });
    story.update();
    // Aborted: the scene ends without calling back.
    playing = false;
    story.update();
    expect(stepDone).toHaveBeenCalledTimes(1);
    finish!();
    expect(stepDone).toHaveBeenCalledTimes(1);
  });
});

describe('mission scenes (J4)', () => {
  const every = Object.values(MISSIONS).flatMap((set, zone) => set.missions.map((m) => ({ m, zone: zone as ZoneId, giver: set.npcs.find((n) => n.mission === m.id) ?? null })));

  it('every mission has a giver to brief it, and the briefing tells the pitch over a title card', () => {
    expect(every.length).toBeGreaterThan(150);
    for (const { m, zone, giver } of every) {
      expect(giver, m.id).not.toBeNull();
      const s = briefingScene(m, giver!, [giver!.pos[0] + 2, giver!.pos[1] + 2], zone);
      expect(s.shots[0].card?.title).toBe(m.title);
      expect(s.shots.flatMap((x) => x.lines ?? []).map((l) => l.text)).toEqual([m.pitch]);
      expect(s.cast?.find((c) => c.id === 'giver')?.npc).toBe(giver!.id);
    }
  });

  it('accepting reveals where the mission leads, unless it starts right there', () => {
    let reveals = 0;
    for (const { m, zone, giver } of every) {
      const s = missionStartScene(m, giver!.pos, zone);
      if (!s) continue;
      reveals++;
      expect(s.shots[0].frame?.kind).toBe('reveal');
      expect(s.shots[0].card).toEqual({ title: m.title, sub: m.objective });
    }
    expect(reveals).toBeGreaterThan(80);
  });

  it('finishing: face to face with a giver nearby, over the hero when far', () => {
    for (const { m, zone, giver } of every) {
      const near = missionDoneScene(m, giver, [giver!.pos[0] + 3, giver!.pos[1]], 0, zone);
      const far = missionDoneScene(m, giver, [giver!.pos[0] + 300, giver!.pos[1]], 0, zone);
      expect(near.cast?.some((c) => c.id === 'giver')).toBe(true);
      expect(far.cast?.some((c) => c.id === 'giver')).toBe(false);
      for (const s of [near, far]) {
        expect(s.shots.flatMap((x) => x.lines ?? []).map((l) => l.text)).toEqual([m.done]);
        expect(s.shots[0].card).toEqual({ title: 'Mission complete', sub: m.title });
      }
    }
  });
});

describe('boss scenes (J5)', () => {
  const valid = (s: Cutscene, label: string): void => {
    const ids = new Set((s.cast ?? []).map((c) => c.id));
    for (const sh of s.shots) {
      if (sh.frame) expect(ids.has(sh.frame.a), label).toBe(true);
      if (typeof sh.frame?.b === 'string') expect(ids.has(sh.frame.b), label).toBe(true);
      for (const a of sh.act ?? []) expect(ids.has(a.id), label).toBe(true);
    }
  };

  it('every Warden descends under its own name, and the real one waits, hidden', () => {
    for (const z of Object.keys(ZONES).map(Number) as ZoneId[]) {
      const s = wardenRevealScene(z, ZONES[z].boss, [0, 0], 77);
      valid(s, ZONES[z].name);
      expect(s.cast?.find((c) => c.kind === 'warden')?.replaces).toBe(77);
      expect(s.shots.find((x) => x.card)?.card?.title).toBe(nameCard(ZONES[z].bossName).title);
      // World time all but stops through the reveal.
      for (const sh of s.shots) expect(sh.slowmo).toBeLessThan(0.1);
      const v = victoryScene(z, [0, 0], 0);
      valid(v, ZONES[z].name);
      expect(v.shots.at(-1)?.card).toEqual({ title: 'VICTORY', sub: ZONES[z].name });
    }
    expect(nameCard('Lunu Yakinni, the Salt Witch')).toEqual({ title: 'Lunu Yakinni', sub: 'the Salt Witch' });
    expect(nameCard('The Ash Gladiator')).toEqual({ title: 'The Ash Gladiator' });
  });

  it('every champion squares up under its name and title', () => {
    expect(CHAMPIONS.length).toBeGreaterThanOrEqual(10);
    for (const c of CHAMPIONS) {
      const s = championScene(c.zone, c.name, c.title, c.home, [0, 0], 5);
      valid(s, c.id);
      expect(s.shots[0].card).toEqual({ title: c.name, sub: c.title });
      valid(championClaimedScene(c.zone, c.name, [0, 0], 0), c.id);
    }
  });

  it('the Red Quill villains step out in their own looks and say their first line', () => {
    for (const name of ['Lord Ashgrave', 'Morwen, the Grey Lady', 'Minister Gwak']) {
      const first = phasesFor(name)[0];
      const s = villainScene(ZoneId.Meadows, name, first.title, first.line, [10, 10], [0, 0], 9);
      valid(s, name);
      const v = s.cast!.find((c) => c.id === 'villain')!;
      expect(v.look).toBe(VILLAINS[name].look);
      expect(v.replaces).toBe(9);
      expect(s.shots.flatMap((x) => x.lines ?? [])).toEqual([{ speaker: name, text: first.line }]);
    }
  });
});

describe('land flyovers (J6)', () => {
  it('every land opens on its name, sweeps three landmarks and comes down to the hero', () => {
    for (const z of Object.keys(ZONES).map(Number) as ZoneId[]) {
      const s = flyoverScene(z, [5, -8], 0.4);
      const label = ZONES[z].name;
      expect(s.shots[0].card, label).toEqual({ title: ZONES[z].name, sub: ZONES[z].subtitle });
      const pois = s.shots.slice(1, -1);
      expect(pois.length, label).toBe(Math.min(3, ZONES[z].pois.length));
      pois.forEach((sh, i) => expect(sh.card?.title, label).toBe(ZONES[z].pois[i][0]));
      const last = s.shots[s.shots.length - 1];
      expect(last.frame?.a).toBe('hero');
      expect(s.cast?.map((c) => c.id)).toEqual(['hero']);
      for (const sh of s.shots) {
        for (const p of [sh.from, sh.to, sh.look].filter(Boolean)) expect((p as number[]).every(Number.isFinite), label).toBe(true);
        // Flying cameras stay well above the ground.
        if (sh.from) expect(sh.from[1], label).toBeGreaterThan(20);
      }
    }
  });

  it('the story waits for another scene to finish before it moves on', () => {
    const ch = CHAPTERS.find((c) => c.steps[0].goal.kind === 'talk')!;
    const npc = (ch.steps[0].goal as { npc: string }).npc;
    let busy = true;
    const h = {
      zoneId: () => ch.zone, playerPos: () => ({ x: 0, y: 0, z: 0 }), captured: () => 0, victory: () => false, missionDone: () => false,
      talkingTo: () => npc, colossusFelled: () => false, play: vi.fn(), banner: vi.fn(), toast: vi.fn(), reward: vi.fn(), save: vi.fn(),
      level: () => 1, missionsDone: () => 0, trialDone: () => false, trialStatus: () => null, synced: () => false, contractDone: () => false, contractPos: () => null,
      stepDone: vi.fn(), sceneActive: () => busy,
    } as unknown as StoryHost;
    const story = new Story(h);
    story.load({ v: STORY_VERSION, chapter: CHAPTERS.indexOf(ch), step: 0, count: 0, seen: true, id: ch.id });
    story.update();
    expect(story.progress.step).toBe(0);
    busy = false;
    story.update();
    expect(story.progress.step).toBe(1);
  });
});

describe('the story so far (J7)', () => {
  it('opens on "Previously…", retells up to two chapters and names the one under way', () => {
    for (let i = 0; i <= CHAPTERS.length; i++) {
      const past = CHAPTERS.slice(Math.max(0, i - 2), i);
      const cur = CHAPTERS[i] ?? null;
      const s = recapScene(past, cur, ZoneId.Meadows, [3, 4], 1);
      expect(s.shots[0].card).toEqual({ title: 'Previously…' });
      const told = s.shots.flatMap((x) => x.lines ?? []).map((l) => l.text);
      expect(told).toEqual([...past, ...(cur ? [cur] : [])].map((c) => c.synopsis));
      expect(s.shots.slice(1).map((x) => x.card?.title).filter(Boolean)).toEqual([...past, ...(cur ? [cur] : [])].map((c) => c.title));
      expect(s.shots.every((x) => x.frame?.a === 'hero')).toBe(true);
      // Long enough to read every line.
      for (const sh of s.shots) for (const l of sh.lines ?? []) expect(sh.dur).toBeGreaterThanOrEqual(lineSeconds(l.text));
    }
  });
});
