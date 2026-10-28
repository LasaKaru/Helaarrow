import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Siege } from '../src/game/Siege';
import { Tutorial, type TutorialHost } from '../src/game/Tutorial';
import { dictionaries, setLanguage } from '../src/i18n';
import { SI } from '../src/i18n/si';
import { MISSION_TYPE_NAMES, MISSIONS } from '../shared/missions';
import { ZONES } from '../shared/zones';
import { ZoneId } from '../shared/terrain';
import type { GameContext } from '../src/game/context';

// Fixes from the simulated playtest (ten players, real input, the first hour).

describe('ambient Yaksha packs (playtest)', () => {
  const siege = (): { s: Siege; spawned: number[] } => {
    const spawned: number[] = [];
    const enemies = { enemies: new Map(), spawn: (k: number) => { spawned.push(k); }, aliveForSite: () => 0 };
    const ctx = { isAuthority: true, targets: () => [{ pos: new THREE.Vector3(0, 0, 0) }], effects: { spawnBeam: () => {} } } as unknown as GameContext;
    const s = new Siege(ctx, enemies as never, { onWave() {}, onCaptured() {}, onSiteChanged() {}, onVictory() {}, onBossSpawn() {} } as never, 'campaign', ZONES[ZoneId.Meadows]);
    return { s, spawned };
  };

  it('stay away while the game is calm (tutorial, scenes, the first moments)', () => {
    const { s, spawned } = siege();
    s.calm = true;
    for (let i = 0; i < 60 * 90; i++) s.update(1 / 60);
    expect(spawned).toEqual([]);
  });

  it('roam as before once it is not', () => {
    const { s, spawned } = siege();
    for (let i = 0; i < 60 * 30; i++) s.update(1 / 60);
    expect(spawned.length).toBeGreaterThan(0);
  });
});

describe('tutorial wording (playtest)', () => {
  afterEach(() => setLanguage('en'));
  beforeAll(async () => { await dictionaries(); });

  const run = (device: 'keys' | 'pad' | 'touch'): { cards: string[]; tut: Tutorial; host: { device: typeof device } } => {
    const cards: string[] = [];
    const host = {
      device,
      player: { pos: new THREE.Vector3(), isSprinting: false, grounded: true, dodging: false, isCrow: false, addInk() {} },
      stats: { fired: 0, perfect: 0, inkFired: 0, kills: 0, casts: 0, items: 0, mapOpened: 0, talked: 0 },
      key: () => 'K', spawnDummy() {}, toast() {}, reward() {}, ding() {},
      show: (html: string | null) => { if (html) cards.push(html); },
    };
    const tut = new Tutorial({ ...host, device: () => host.device, get player() { return host.player; }, get stats() { return host.stats; } } as unknown as TutorialHost);
    return { cards, tut, host };
  };

  it('speaks to the device in hand: keys and mouse, a controller, or touch', () => {
    const keys = run('keys'); keys.tut.start();
    expect(keys.cards.at(-1)).toContain('look with the mouse');
    const pad = run('pad'); pad.tut.start();
    expect(pad.cards.at(-1)).toContain('right stick');
    expect(pad.cards.at(-1)).not.toContain('mouse');
    const touch = run('touch'); touch.tut.start();
    expect(touch.cards.at(-1)).toContain('dragging the right side of the screen');
  });

  it('rewords the card when the player picks up a controller mid-step', () => {
    const r = run('keys'); r.tut.start();
    r.host.device = 'pad';
    r.tut.update(1 / 60);
    expect(r.cards.at(-1)).toContain('right stick');
  });

  it('is translated: the first card in Sinhala and Japanese', () => {
    setLanguage('si');
    const si = run('keys'); si.tut.start();
    expect(si.cards.at(-1)).toContain('තණබිමේ ඇවිදින්න');
    setLanguage('ja');
    const ja = run('pad'); ja.tut.start();
    expect(ja.cards.at(-1)).toContain('草原を歩こう');
    expect(ja.cards.at(-1)).toContain('左スティック');
  });
});

describe('journal and HUD labels (playtest)', () => {
  it('every mission type has a readable, translated label', () => {
    const used = new Set(Object.values(MISSIONS).flatMap((z) => z.missions.map((m) => m.type)));
    for (const type of used) {
      const name = MISSION_TYPE_NAMES[type];
      expect(name, type).toBeTruthy();
      expect(SI[name], `${type}: ${name}`).toBeTruthy();
    }
  });

  it('the strings the Japanese and Sinhala players saw in English are in every dictionary', async () => {
    const keys = ['Walk the meadow', 'BONE', 'CRIMSON', 'AZURE', 'DREAM', 'In progress', 'Available', 'Completed', 'Siege', 'Reward', 'Ink Shards', 'Saved',
      '‹ Back to the meadow', 'Reclaim {0}', 'Monsoon rain', 'WASD move', 'Begin the story in the Bone Meadows', 'Start in another land'];
    for (const [lang, dict] of Object.entries(await dictionaries())) for (const k of keys) expect(dict[k], `${lang}: ${k}`).toBeTruthy();
  });
});

describe('banner guidance (playtest)', () => {
  it('points at the banner under siege, not at the nearest unclaimed one', async () => {
    const { Story } = await import('../src/game/Story');
    const { CHAPTERS, STORY_VERSION } = await import('../shared/story');
    const i = CHAPTERS.findIndex((c) => c.steps.some((s) => s.goal.kind === 'banners'));
    const ch = CHAPTERS[i];
    const step = ch.steps.findIndex((s) => s.goal.kind === 'banners');
    const story = new Story({ zoneId: () => ch.zone, playerPos: () => ({ x: 0, y: 0, z: 0 }), captured: () => 0, level: () => 1 } as never);
    story.load({ v: STORY_VERSION, chapter: i, step, count: 0, seen: true, id: ch.id });
    const near = { x: 5, z: 5, open: true }, sieged = { x: 120, z: 90, open: false, active: true };
    expect(story.objective([near, sieged])?.target).toEqual([120, 90]);
    expect(story.objective([near, { ...sieged, active: false }])?.target).toEqual([5, 5]);
  });
});
