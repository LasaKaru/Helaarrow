import * as THREE from 'three';
import type { Player } from '../player/Player';
import type { Action } from '../core/Input';
import { EnemyKind } from '../../shared/rules';
import { t } from '../i18n';

export const TUTORIAL_KEY = 'helarrow.tutorialDone.v1';

/** Counters the game bumps as things happen; steps compare against a snapshot. */
export interface TutorialStats {
  fired: number;
  perfect: number;
  inkFired: number;
  kills: number;
  casts: number;
  items: number;
  mapOpened: number;
  talked: number;
  masks?: number;
  /** Ink combo reactions set off (README §7.5). */
  reactions?: number;
}

export interface TutorialHost {
  readonly player: Player;
  readonly stats: TutorialStats;
  key(a: Action): string;
  /** How the player is playing right now: the card's wording follows it. */
  device(): 'keys' | 'pad' | 'touch';
  /** Spawn a stunned training Yaksha `dist` metres ahead; returns nothing. */
  spawnDummy(kind: EnemyKind, dist: number): void;
  show(html: string | null, step: number, total: number): void;
  toast(text: string): void;
  reward(shards: number): void;
  ding(): void;
}

interface Step {
  title: string;
  text: (h: TutorialHost) => string;
  enter?: (h: TutorialHost, t: Tutorial) => void;
  done: (h: TutorialHost, t: Tutorial, dt: number) => boolean;
}

const k = (h: TutorialHost, a: Action): string => `<kbd>${h.key(a)}</kbd>`;
/** A translated line with {0}, {1}… filled in (playtest: the tutorial was English in every language). */
const tr = (text: string, ...args: string[]): string => args.reduce((s, a, i) => s.split(`{${i}}`).join(a), t(text));

const STEPS: Step[] = [
  {
    title: 'Walk the meadow',
    text: (h) => h.device() === 'pad' ? t('Move with the left stick and look with the right stick.')
      : h.device() === 'touch' ? t('Move with the stick on the left and look by dragging the right side of the screen.')
      : tr('Move with {0} and look with the mouse.', `${k(h, 'forward')}${k(h, 'left')}${k(h, 'back')}${k(h, 'right')}`),
    enter: (h, t) => t.mark.copy(h.player.pos),
    done: (h, t) => h.player.pos.distanceTo(t.mark) > 6,
  },
  {
    title: 'Run like the wind',
    text: (h) => tr('Hold {0} to sprint. Stamina is the thin yellow bar.', k(h, 'sprint')),
    done: (h, t, dt) => (h.player.isSprinting ? (t.timer += dt) : t.timer) > 1.2,
  },
  {
    title: 'Jump and glide',
    text: (h) => tr('Press {0} to jump. Hold it in the air to glide on your cape.', k(h, 'jump')),
    done: (h, t) => {
      if (!h.player.grounded) t.flag = true;
      return t.flag && h.player.grounded;
    },
  },
  {
    title: 'Draw the line',
    text: (h) => tr('Hold {0} to draw the bow, release to loose. {1} zooms in.', k(h, 'draw'), k(h, 'aim')),
    done: (h, t) => h.stats.fired > t.snap.fired,
  },
  {
    title: 'The perfect release',
    text: () => t('Watch the ring around the crosshair. Release the moment it <b>flashes white</b> for a Perfect Shot: more damage and a red ink star.'),
    done: (h, t) => h.stats.perfect > t.snap.perfect,
  },
  {
    title: 'Banish a Yaksha',
    text: () => t('A training Yaksha is stunned ahead of you. Banish it, and aim for the head!'),
    enter: (h) => h.spawnDummy(EnemyKind.Grunt, 16),
    done: (h, t) => h.stats.kills > t.snap.kills,
  },
  {
    title: 'The Four Inks',
    text: (h) => tr('Inks change your arrows <i>and the world</i>. {0} Crimson explodes, {1} Azure tethers, {2} Dream heals. Loose an ink arrow.', k(h, 'ink2'), k(h, 'ink3'), k(h, 'ink4')),
    done: (h, t) => h.stats.inkFired > t.snap.inkFired,
  },
  {
    title: 'Roll away',
    text: (h) => tr('Press {0} while moving to dodge-roll through attacks.', k(h, 'dodge')),
    done: (h) => h.player.dodging,
  },
  {
    title: 'Become the crow',
    text: (h) => tr('Press {0} to become the crow. {1} boosts, {2} climbs. Press {3} again to land with a shockwave.', k(h, 'crow'), k(h, 'sprint'), k(h, 'jump'), k(h, 'crow')),
    done: (h, t, dt) => {
      if (h.player.isCrow) t.timer += dt;
      return t.timer > 2 && !h.player.isCrow;
    },
  },
  {
    title: 'Powers',
    text: (h) => tr('Cast a power: {0} {1} {2}. Banishing Yakshas charges the {3} Thunder Sigil. Or hold {4} and <i>paint</i> a sigil: V rain, ○ decoy, wall, △ eagle eye, ∿ swarm, Z thunder.', k(h, 'ability1'), k(h, 'ability2'), k(h, 'ability3'), k(h, 'ultimate'), k(h, 'sigil')),
    enter: (h) => { h.player.addInk(100); },
    done: (h, t) => h.stats.casts > t.snap.casts,
  },
  {
    title: 'Pack and pouch',
    text: (h) => tr('Quick-use a Kothala herb with {0}. {1} opens your inventory to equip bows, quivers and charms.', k(h, 'item1'), k(h, 'inventory')),
    done: (h, t) => h.stats.items > t.snap.items,
  },
  {
    title: 'Read the map',
    text: (h) => tr('Open the map with {0}. Click to set a waypoint; the compass at the top points the way.', k(h, 'map')),
    done: (h, t) => h.stats.mapOpened > t.snap.mapOpened,
  },
  {
    title: 'Meet the villagers',
    text: (h) => tr('Villagers with a golden <b>!</b> offer missions. Walk up and press {0} to talk. {1} opens your journal.', k(h, 'interact'), k(h, 'journal')),
    done: (h, t) => h.stats.talked > t.snap.talked,
  },
  {
    title: 'Raise the Blue Banner',
    text: (h) => tr('Red flags on the minimap are banner sites. Stand on one and press {0} to plant the Blue Banner, then hold against the waves. Good luck, archer!', k(h, 'interact')),
    done: (_h, t, dt) => (t.timer += dt) > 9,
  },
];

/**
 * First-run guided tutorial (README §5 onboarding): one short goal at a
 * time, each completed by doing it, with a small reward at the end.
 */
export class Tutorial {
  private index = -1;
  timer = 0;
  flag = false;
  readonly mark = new THREE.Vector3();
  snap: TutorialStats;
  private pause = 0;
  private device = '';
  active = false;

  constructor(private readonly host: TutorialHost) {
    this.snap = { ...host.stats };
  }

  static done(): boolean {
    try {
      return localStorage.getItem(TUTORIAL_KEY) === '1';
    } catch {
      return true;
    }
  }

  /** Training can be skipped only once it has been finished before: the first time, the story waits for it. */
  skippable = false;

  start(): void {
    this.active = true;
    this.skippable = Tutorial.done();
    this.go(0);
  }

  private go(i: number): void {
    this.index = i;
    this.timer = 0;
    this.flag = false;
    this.snap = { ...this.host.stats };
    const s = STEPS[i];
    s.enter?.(this.host, this);
    this.render();
  }

  private render(): void {
    const s = STEPS[this.index];
    this.host.show(`<div class="tut-title">${t(s.title)}</div><div class="tut-text">${s.text(this.host)}</div>`, this.index + 1, STEPS.length);
  }

  update(dt: number): void {
    if (!this.active) return;
    // Picked up a controller (or touched the screen) mid-step: reword the card for it.
    const device = this.host.device();
    if (device !== this.device) {
      this.device = device;
      if (this.pause <= 0 && this.index >= 0) this.render();
    }
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) this.go(this.index + 1);
      return;
    }
    const s = STEPS[this.index];
    if (s.done(this.host, this, dt)) {
      this.host.ding();
      if (this.index + 1 >= STEPS.length) {
        this.finish(true);
        return;
      }
      this.host.show(`<div class="tut-title tut-ok">✔ ${t(s.title)}</div>`, this.index + 1, STEPS.length);
      this.pause = 1.1;
    }
  }

  skip(): void {
    if (this.active && this.skippable) this.finish(false);
  }

  /** Stop without marking the tutorial as finished (leaving to the title screen). */
  stop(): void {
    this.active = false;
    this.host.show(null, 0, 0);
  }

  private finish(completed: boolean): void {
    this.active = false;
    this.host.show(null, 0, 0);
    try {
      localStorage.setItem(TUTORIAL_KEY, '1');
    } catch {
      // Storage unavailable.
    }
    if (completed) {
      this.host.reward(50);
      this.host.toast('Tutorial complete: +50 ◆ Ink Shards');
    }
  }
}
