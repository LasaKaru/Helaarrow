import { GUNS, RANGED, isRanged } from '../../shared/firearms';
import { allFonts } from './fonts';
import { DECK_PROFILE, FRAME_CAPS } from '../../shared/deck';
import { TIER_QUALITY, VENDOR_NAMES, gpuProfile } from '../../shared/gpuTier';
import { detectedGpu } from '../render/detectGpu';
import { OUTFIT_IDS, PETS, PET_IDS, PET_OUTFITS, outfitUnlocked, petUnlocked } from '../../shared/pets';
import { h } from './dom';
import { STUDIO, studioLogo, studioMark, studioPresents } from './brand';
import { LANGUAGES, t, translateTree, type Lang } from '../i18n';
import { COLOR_BLIND_MODES, GYRO_SETTINGS, QUALITY_NAMES, SEASON_SETTINGS, TOUCH_SETTINGS, type GyroSetting, type Settings, type Quality, type ColorBlind, type SeasonSetting, type TouchSetting, type RendererSetting } from '../game/Settings';
import { CONTROL_LAYOUTS, layoutBindings } from '../core/layouts';
import { DEMO } from '../platform/edition';
import { updateLine, type UpdateStatus } from '../platform/Updates';
import { CHANGELOG, type ChangelogEntry } from '../../shared/changelog';
import { demoAllows } from '../../shared/demo';
import { ACTION_LABELS, keyLabel, type Action, type Input, DEFAULT_BINDINGS, PAD_GLYPHS } from '../core/Input';
import { CUTSCENE_SETTINGS, type CutsceneSetting } from '../../shared/cinema';
import { PAD_GLYPH_SETTINGS, resolvePadStyle, styleGlyph, type PadGlyphSetting } from '../core/padGlyphs';
import type { BodyModel, PlayerLook, RoomListing } from '../../shared/protocol';
import { REGIONS, detectRegion, regionName } from '../../shared/regions';
import { LOOKS, LOOK_NAMES, isLook } from '../../shared/look';
import { MenuArt } from './MenuArt';
import { RULESETS, RULE_HINTS, RULE_NAMES, isRuleset } from '../../shared/ruleset';
import { sanitizeName, sanitizeRoom, BODY_MODELS, BODY_MODEL_NAMES, HAIR_STYLES, OUTFITS, CAPE_STYLES, HEADGEAR, FACE_MARKS, EARS } from '../../shared/protocol';
import { HEROES } from '../../shared/heroes';
import { ABILITIES, type AbilityId } from '../../shared/abilities';
import { MODE_NAMES, type GameMode } from '../game/Siege';
import { ZONES, type ZoneDef } from '../../shared/zones';
import { ZoneId } from '../../shared/terrain';

export interface SlotSummary {
  slot: number;
  zone: ZoneId;
  updated: number;
  playTime: string;
  percent: number;
  hero: string;
  /** The story is finished: offer New Game+. */
  finished?: boolean;
  ngPlus?: number;
  /** Played under the Scribe's Test (L2). */
  scribe?: boolean;
  /** The level being played (H9), while the story runs. */
  level?: number;
}

/** One copy of a save on the conflict screen (G29). */
export interface SaveCopyView {
  hero: string;
  zone: ZoneId;
  chapter: string;
  percent: number;
  playTime: string;
  seconds: number;
  updated: number;
  ngPlus: number;
}

/** A slot played both here and on another machine since they last synced. */
export interface SaveConflictView {
  slot: number;
  here: SaveCopyView;
  cloud: SaveCopyView;
  /** The empty slot "keep both" would use, or null when every slot is taken. */
  spare: number | null;
}

export interface MenuActions {
  play(mode: GameMode, zone: ZoneId): void;
  host(mode: GameMode, zone: ZoneId, pub: boolean, dedicated?: boolean): void;
  /** Quick match: join the fullest public room of this mode, or host one. */
  quickMatch(mode: GameMode, zone: ZoneId): void;
  /** Public rooms for the server browser (null when offline). */
  browse(): Promise<RoomListing[] | null>;
  /** Steam relay co-op (L1): host for Steam friends with no game server; null outside the desktop build. */
  steam?: { available(): boolean; host(mode: GameMode, zone: ZoneId): void; invite(): void; hosting(): boolean } | null;
  /** Gyro aiming (L2): the motion controller found, and asking the browser for one. */
  gyro?: { status(): string; canRequest(): boolean; request(): Promise<boolean> };
  join(code: string, spectate?: boolean): void;
  resume(): void;
  inventory(): void;
  journal(): void;
  skills(): void;
  challenges(): void;
  /** Live events on real-world dates (L1). */
  events?(): void;
  /** Couch co-op (W4): add or remove a second player on another controller; null while it can't be used. */
  player2?: { state(): 'none' | 'waiting' | 'joined'; add(): void; remove(): void } | null;
  codex(): void;
  editor(): void;
  /** Stream mode: start reading a Twitch channel's chat (null stops). */
  stream(channel: string | null): void;
  /** Desktop build only: leave the game (null in the browser). */
  quitApp: (() => void) | null;
  map(): void;
  photo(): void;
  intro(): void;
  tutorial(): void;
  slots(): (SlotSummary | null)[];
  /** Settle a save conflict (G29); resolves false if it could not be applied. */
  resolveConflict?(slot: number, choice: 'local' | 'cloud' | 'both'): Promise<boolean>;
  newGame(slot: number, zone: ZoneId): void;
  loadSlot(slot: number): void;
  newGamePlus?(slot: number, scribe?: boolean): void;
  deleteSlot(slot: number): void;
  /** All slots as a portable file (browser backup / another device). */
  exportSaves(): string;
  /** Restore slots from a file; returns how many were restored, -1 if it is not a save file. */
  importSaves(text: string): number;
  skipTutorial(): void;
  quit(): void;
  /** Invite link for the current online room (null offline). */
  invite(): string | null;
  settingsChanged(): void;
  /** Recent errors as text (Settings › Privacy). */
  errorReport(): string;
  resetTelemetryId(): void;
  lookChanged(look: PlayerLook): void;
  /** Lifetime stats for pet unlocks. */
  petStats(): Partial<Record<string, number>>;
  click(): void;
  /** Settings › Troubleshooting (H2–H4). */
  trouble?: TroubleActions;
  /** The level map (H9). */
  levelMap?(): LevelMapView;
  /** The daily streak line for the title screen (H10). */
  streak?(): string | null;
  /** Desktop auto-updates (I2); absent in the browser. */
  updates?: UpdateActions;
}

/** Settings › Updates and the title's "update ready" banner (I2). */
export interface UpdateActions {
  status(): UpdateStatus | null;
  check(): void;
  download(): void;
  /** Save, close and install the downloaded update. */
  install(): void;
  setAuto(on: boolean): void;
}

/** One row of the level map, and the map's totals (H9). */
export interface LevelMapView {
  rows: { n: number; title: string; act: number; zone: string; steps: number; par: number; boss: boolean; stars: number; best: number; seal: boolean; state: 'done' | 'current' | 'locked' }[];
  stars: number;
  max: number;
  chests: number;
  /** Ink seals found (H10). */
  seals: number;
  training: boolean;
}

/** Fixes the player can reach from Settings › Troubleshooting. */
export interface TroubleActions {
  /** Safe Mode is on this session. */
  safeMode(): boolean;
  /** Background systems paused after errors, by name. */
  paused(): string[];
  /** Reload into or out of Safe Mode (saving first). */
  restart(safe: boolean): void;
  /** Make Safe Mode's light settings the player's own. */
  keepSafe(): void;
  /** Step the graphics down to hold the frame rate; says what changed. */
  fixLag(): string;
  /** Graphics settings back to their defaults. */
  resetGraphics(): string;
  /** Move the hero to safe ground nearby (only while playing). */
  unstuck: (() => string) | null;
  /** Drop the running side mission so its giver offers it fresh (only while one runs). */
  resetMission: (() => string) | null;
  /** Check every save slot; says what was found. */
  checkSaves(): string;
  /** Build, device, frame rate and recent errors, for a bug report. */
  diagnostics(): string;
  /** Desktop only: open the folder with the shell's log file. */
  openLogs: (() => void) | null;
}

type Screen = 'title' | 'slots' | 'conflict' | 'zones' | 'inventory' | 'journal' | 'skills' | 'challenges' | 'events' | 'codex' | 'map' | 'coop' | 'wardrobe' | 'settings' | 'controls' | 'pause' | 'credits' | 'whatsnew' | 'levels' | 'end' | 'none';

const LOOK_FIELDS: [keyof PlayerLook, string][] = [
  ['hair', 'Hair'], ['skin', 'Skin'], ['cape', 'Cape'], ['top', 'Armour'], ['skirt', 'Skirt'], ['legs', 'Leggings'], ['bow', 'Bow'],
];

/** Title screen, lobby, wardrobe, settings, controls, pause and end screens. */
export class Menu {
  readonly root: HTMLDivElement;
  private screen: Screen = 'title';
  private returnTo: Screen = 'title';
  private status: HTMLDivElement | null = null;
  inGame = false;
  tutorialActive = false;
  /** What's new: the notes to show, and whether they arrived with an update (I2). */
  private news: { entries: readonly ChangelogEntry[]; updated: boolean; back: Screen } = { entries: CHANGELOG, updated: false, back: 'title' };
  /** Live update status, and the elements that show it. */
  private update: UpdateStatus | null = null;
  private updateEls: { line?: HTMLElement; banner?: HTMLElement; actions?: HTMLElement } = {};

  constructor(parent: HTMLElement, private readonly settings: Settings, private readonly input: Input, private readonly actions: MenuActions) {
    this.root = h('div', { class: 'menu' });
    parent.append(this.root);
    this.show('title');
  }

  get visible(): boolean {
    return this.screen !== 'none';
  }

  get current(): Screen {
    return this.screen;
  }

  show(screen: Screen): void {
    this.screen = screen;
    this.root.classList.toggle('hidden', screen === 'none');
    this.root.classList.toggle('dim', this.inGame);
    this.root.innerHTML = '';
    if (screen === 'none') return;
    const build: Record<Exclude<Screen, 'none'>, () => HTMLElement> = {
      title: () => this.title(),
      zones: () => this.zones(),
      slots: () => this.slotsScreen(),
      conflict: () => this.conflictScreen(),
      coop: () => this.coop(),
      wardrobe: () => this.wardrobe(),
      settings: () => this.settingsScreen(),
      controls: () => this.controls(),
      pause: () => this.pause(),
      credits: () => this.credits(),
      whatsnew: () => this.whatsNewScreen(),
      levels: () => this.levelsScreen(),
      end: () => h('div'),
      inventory: () => h('div'),
      journal: () => h('div'),
      skills: () => h('div'),
      challenges: () => h('div'),
      events: () => h('div'),
      codex: () => h('div'),
      map: () => h('div'),
    };
    this.root.append(build[screen]());
    translateTree(this.root);
  }

  /** Gamepad / keyboard menu navigation: move focus between buttons. */
  navigate(delta: number): void {
    const items = [...this.scope().querySelectorAll<HTMLElement>('button, input, select')].filter((el) => el.offsetParent !== null);
    if (items.length === 0) return;
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = items[(i + delta + items.length) % items.length] ?? items[0];
    next.focus();
  }

  activate(): void {
    const el = document.activeElement as HTMLElement | null;
    if (el && this.scope().contains(el)) el.click();
    else this.navigate(1);
  }

  /** Cards over the menu (the recovery screen, Level Complete) take the pad's focus first. */
  private scope(): HTMLElement {
    return document.querySelector<HTMLElement>('.recovery, .level-card') ?? this.root;
  }

  /** Show an externally built screen (inventory, journal). */
  showCustom(screen: 'inventory' | 'journal' | 'skills' | 'challenges' | 'events' | 'codex' | 'map', el: HTMLElement): void {
    this.screen = screen;
    this.root.classList.remove('hidden');
    this.root.classList.add('dim');
    this.root.innerHTML = '';
    this.root.append(el);
    translateTree(el);
  }

  setStatus(text: string): void {
    if (this.status) this.status.textContent = t(text);
  }

  showEnd(title: string, lines: string[], continueLabel: string | null, onContinue?: () => void): void {
    this.screen = 'end';
    this.root.classList.remove('hidden');
    this.root.classList.add('dim');
    this.root.innerHTML = '';
    const panel = h('div', { class: 'panel center' },
      h('h1', { class: 'logo small', text: title }),
      ...lines.map((l) => h('p', { class: 'lead', text: l })),
      h('div', { class: 'stack' },
        continueLabel ? this.button(continueLabel, () => { onContinue?.(); }) : null,
        this.button('Return to title', () => this.actions.quit()),
      ),
    );
    this.root.append(panel);
    translateTree(panel);
  }

  /** Pause menu: add or remove Player 2 (couch co-op, Steam Remote Play Together). */
  private player2Button(): HTMLElement | null {
    const p2 = this.actions.player2;
    if (!p2) return null;
    const st = p2.state();
    if (st === 'joined') return this.button('Remove Player 2', () => { p2.remove(); this.show('pause'); }, 'ghost');
    if (st === 'waiting') return this.button('Player 2: press A on your controller… (cancel)', () => { p2.remove(); this.show('pause'); }, 'ghost');
    return this.button('Add Player 2 (second controller)', () => { p2.add(); this.show('pause'); });
  }

  private button(label: string, fn: () => void, cls = ''): HTMLButtonElement {
    return h('button', { class: `btn ${cls}`, onclick: () => { this.actions.click(); fn(); } }, label);
  }

  /** Gamepad B / Esc in sub-menus: go back one screen. Returns false at the top level. */
  goBack(): boolean {
    if (this.screen === 'title' || this.screen === 'pause' || this.screen === 'none' || this.screen === 'end') return false;
    if (this.screen === 'inventory' || this.screen === 'journal' || this.screen === 'skills' || this.screen === 'challenges' || this.screen === 'events' || this.screen === 'codex' || this.screen === 'map') return false;
    this.show(this.screen === 'zones' || this.screen === 'coop' ? 'title' : this.returnTo);
    return true;
  }

  private back(to: Screen): HTMLButtonElement {
    return this.button('‹ Back', () => this.show(to), 'ghost');
  }

  private title(): HTMLElement {
    const art = this.settings.menuArt === 'illustrated';
    const screen = h('div', { class: `title-screen${art ? ' illustrated' : ''}` },
      h('div', { class: 'brand' },
        studioPresents('title-studio'),
        art ? h('div', { class: 'logo-row' }, bowMark(), h('h1', { class: 'logo', text: 'HELARROW' })) : h('h1', { class: 'logo', text: 'HELARROW' }),
        DEMO ? h('div', { class: 'demo-tag', text: 'Demo' }) : null,
        h('p', { class: 'tagline', text: 'Draw the line. Loose the arrow. Become the crow.' }),
        (() => { const s = this.actions.streak?.(); return s ? h('p', { class: 'streak-line', text: s }) : null; })()),
      this.updateBanner(),
      h('div', { class: 'stack' },
        ...(() => {
          const latest = this.actions.slots().filter((s): s is SlotSummary => !!s).sort((a, b) => b.updated - a.updated)[0];
          return latest ? [this.button(`Continue · ${latest.level ? `${t('Level')} ${latest.level} · ` : ''}${ZONES[latest.zone].name}`, () => this.actions.loadSlot(latest.slot), 'primary')] : [];
        })(),
        this.button('Play', () => this.show('slots'), this.actions.slots().some((s) => s) ? '' : 'primary'),
        this.actions.levelMap && this.actions.slots().some((s) => s) ? this.button('Level map', () => { this.returnTo = 'title'; this.show('levels'); }) : null,
        this.button('Tutorial', () => this.actions.tutorial()),
        this.button('Endless Siege', () => this.actions.play('endless', this.selectedZone)),
        this.button('Co-op Online', () => this.show('coop')),
        this.button('Settings', () => { this.returnTo = 'title'; this.show('settings'); }),
      ),
      // Playtest: fourteen big buttons ran off the bottom of a 720p screen. The rest sit in a compact grid.
      h('div', { class: 'title-more' },
        this.button('Heroes & Wardrobe', () => { this.returnTo = 'title'; this.show('wardrobe'); }),
        this.button('Hero Skills', () => this.actions.skills()),
        this.button('Challenges', () => this.actions.challenges()),
        this.actions.events ? this.button('Events', () => this.actions.events!()) : null,
        this.button('Achievements & Codex', () => this.actions.codex()),
        this.button('Map Editor & Workshop', () => this.actions.editor()),
        this.button('Controls', () => { this.returnTo = 'title'; this.show('controls'); })),
      h('div', { class: 'title-links' },
        this.button('Watch intro', () => this.actions.intro(), 'ghost'),
        this.button("What's new", () => this.showWhatsNew(CHANGELOG, false), 'ghost'),
        this.button('Credits', () => this.show('credits'), 'ghost'),
        this.actions.quitApp ? this.button('Quit to desktop', () => this.actions.quitApp?.(), 'ghost') : null),
      this.settings.telemetryAsked ? null : this.consent(),
      studioMark('title-mark'),
      h('p', { class: 'footnote', html: `${t('WASD move')} · ${t('Mouse aim')} · <b>${t('Hold LMB')}</b> ${t('draw, release to loose')} · <b>1–4</b> ${t('inks')} · <b>Q</b> ${t('crow')} · <b>E</b> ${t('plant banner')}` }),
    );
    // The illustrated title (a setting): the key art behind the menu, brought to life.
    if (art) screen.prepend(new MenuArt(document.body.classList.contains('reduced-motion')).root);
    return screen;
  }

  /** First-run privacy question (README §22): nothing is sent unless the player says yes. */
  private consent(): HTMLElement {
    const answer = (errors: boolean, stats: boolean): void => {
      this.settings.shareErrors = errors;
      this.settings.shareAnalytics = stats;
      this.settings.telemetryAsked = true;
      this.actions.settingsChanged();
      this.show('title');
    };
    return h('div', { class: 'consent panel' },
      h('b', { text: 'Help improve HELARROW?' }),
      h('p', { class: 'small', text: 'Send anonymous crash reports and gameplay stats. No names, chat or room codes. You can change this any time in Settings › Privacy.' }),
      h('div', { class: 'row' },
        this.button('Crash reports + stats', () => answer(true, true), 'primary'),
        this.button('Crash reports only', () => answer(true, false)),
        this.button('No thanks', () => answer(false, false), 'ghost')));
  }

  selectedZone: ZoneId = ZoneId.Meadows;

  private zoneCard(z: ZoneDef, onPick: () => void): HTMLElement {
    const locked = DEMO && !demoAllows(z.id);
    const card = h('button', { class: `zone-card zone-${z.key}${z.id === this.selectedZone ? ' selected' : ''}${locked ? ' locked' : ''}` },
      locked ? h('span', { class: 'zone-lock', text: 'Full game' }) : null,
      h('span', { class: 'zone-name', text: z.name }),
      h('span', { class: 'zone-blurb', text: z.blurb }),
      h('span', { class: 'zone-boss', text: `Warden: ${z.bossName.split(',')[0]}` }));
    card.addEventListener('click', () => {
      this.actions.click();
      if (locked) {
        card.classList.add('shake');
        window.setTimeout(() => card.classList.remove('shake'), 400);
        return;
      }
      this.selectedZone = z.id;
      onPick();
    });
    return card;
  }

  /** Pick a save slot: continue it, or start a new game in an empty one. */
  pendingSlot: number | null = null;

  private slotsScreen(): HTMLElement {
    const cards = this.actions.slots().map((s, i) => {
      if (!s) {
        // Playtest: a newcomer was asked to choose between fifteen lands before playing anything.
        // A new game starts the story where it begins; another land is a small extra.
        const other = h('button', { class: 'btn chip ghost', text: 'Start in another land' }) as HTMLButtonElement;
        other.addEventListener('click', (e) => { e.stopPropagation(); this.actions.click(); this.pendingSlot = i; this.show('zones'); });
        return h('div', { class: 'slot-card empty' },
          h('button', { class: 'slot-main', onclick: () => { this.actions.click(); this.selectedZone = ZoneId.Meadows; this.actions.newGame(i, ZoneId.Meadows); } },
            h('span', { class: 'slot-num', text: `Slot ${i + 1}` }), h('span', { class: 'slot-zone', text: 'New game' }), h('span', { class: 'slot-meta', text: 'Begin the story in the Bone Meadows' })),
          other);
      }
      let armed = false;
      const del = h('button', { class: 'btn chip ghost', text: 'Delete' }) as HTMLButtonElement;
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        this.actions.click();
        if (!armed) {
          armed = true;
          del.textContent = 'Confirm delete';
          return;
        }
        this.actions.deleteSlot(i);
        this.show('slots');
      });
      return h('div', { class: 'slot-card' },
        h('button', { class: 'slot-main', onclick: () => { this.actions.click(); this.actions.loadSlot(i); } },
          h('span', { class: 'slot-num', text: `Slot ${i + 1} · ${s.hero}${s.ngPlus ? ` · NG+${s.ngPlus}` : ''}${s.scribe ? ' · ✒ Scribe’s Test' : ''}` }),
          h('span', { class: 'slot-zone', text: ZONES[s.zone].name }),
          h('span', { class: 'slot-meta', text: `${s.percent}% complete · ${s.playTime} · ${new Date(s.updated).toLocaleString()}` }),
          h('span', { class: 'slot-bar' }, h('span', { style: `width:${s.percent}%` }))),
        s.finished && this.actions.newGamePlus ? h('button', { class: 'btn chip', title: 'Start the story again with your gear, levels and shards. Yakshas come remixed and stronger, Wardens fight a fourth phase; rewards are richer.', onclick: (e: Event) => { e.stopPropagation(); this.actions.click(); this.actions.newGamePlus!(i); } }, `New Game+ ${(s.ngPlus ?? 0) + 1}`) : null,
        s.finished && this.actions.newGamePlus ? h('button', { class: 'btn chip', title: 'New Game+ under the Scribe’s Test: harder hits, more health, a tighter perfect draw, no healing out of combat, and falling alone spills a tenth of your shards. Rewards ×1.5, and a seal for every Warden.', onclick: (e: Event) => { e.stopPropagation(); this.actions.click(); this.actions.newGamePlus!(i, true); } }, '✒ Scribe’s Test') : null,
        del);
    });
    return h('div', { class: 'panel wide' },
      h('h2', { text: 'Save slots' }),
      h('p', { class: 'lead', text: 'Progress saves automatically when you reclaim a banner, finish a mission, pause, or every minute.' }),
      h('div', { class: 'slot-grid' }, ...cards),
      h('div', { class: 'stack row-end' }, this.saveFileButtons(), this.back('title')),
    );
  }

  /** Save conflicts waiting for the player (G29), set by the game after the Steam Cloud check. */
  conflicts: SaveConflictView[] = [];

  /** Two copies of one save: show both and let the player choose (G29). */
  private conflictScreen(): HTMLElement {
    const c = this.conflicts[0];
    if (!c) return this.title();
    const card = (label: string, v: SaveCopyView, other: SaveCopyView): HTMLElement =>
      h('div', { class: 'slot-card conflict-card' },
        h('span', { class: 'slot-num', text: label }),
        h('span', { class: 'slot-zone', text: ZONES[v.zone].name }),
        h('span', { class: 'slot-meta', text: `${v.hero}${v.ngPlus ? ` · NG+${v.ngPlus}` : ''} · ${v.chapter}` }),
        h('span', { class: 'slot-meta', text: `${v.percent}% complete · ${v.playTime}` }),
        h('span', { class: 'slot-meta', text: `Saved ${new Date(v.updated).toLocaleString()}` }),
        h('span', { class: 'slot-bar' }, h('span', { style: `width:${v.percent}%` })),
        h('div', { class: 'conflict-tags' },
          v.updated > other.updated ? h('span', { class: 'tag', text: 'Newer' }) : null,
          v.seconds > other.seconds ? h('span', { class: 'tag', text: 'Played longer' }) : null));
    const status = h('p', { class: 'small' });
    const choose = (choice: 'local' | 'cloud' | 'both'): void => {
      this.actions.click();
      void this.actions.resolveConflict?.(c.slot, choice).then((ok) => {
        if (!ok) {
          status.textContent = 'That did not work. Try another choice.';
          return;
        }
        this.conflicts.shift();
        this.show(this.conflicts.length ? 'conflict' : 'slots');
      });
    };
    return h('div', { class: 'panel wide' },
      h('h2', { text: 'Two copies of a save' }),
      h('p', { class: 'lead', text: `Slot ${c.slot + 1} was played on this device and on another since they last synced. Choose which copy to keep.` }),
      h('div', { class: 'slot-grid' }, card('This device', c.here, c.cloud), card('Steam Cloud', c.cloud, c.here)),
      status,
      h('div', { class: 'stack row-end' },
        this.button('Keep this device', () => choose('local')),
        this.button('Use Steam Cloud', () => choose('cloud')),
        c.spare !== null ? this.button(`Keep both (the cloud copy goes to slot ${c.spare + 1})`, () => choose('both'), 'ghost') : null));
  }

  /** Export every slot to a file, or bring one back (newer slots win). */
  private saveFileButtons(): HTMLElement {
    const status = h('span', { class: 'save-io-status' });
    const exp = this.button('Export saves', () => {
      const url = URL.createObjectURL(new Blob([this.actions.exportSaves()], { type: 'application/json' }));
      const a = h('a', { href: url, download: `helarrow-saves-${new Date().toISOString().slice(0, 10)}.json` }) as HTMLAnchorElement;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent = 'Saved to your downloads';
    }, 'ghost');
    const file = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' }) as HTMLInputElement;
    file.addEventListener('change', async () => {
      const f = file.files?.[0];
      if (!f || f.size > 1 << 20) return;
      const n = this.actions.importSaves(await f.text());
      if (n > 0) this.show('slots');
      else status.textContent = n < 0 ? 'That is not a Helarrow save file' : 'Your saves are already newer';
    });
    const imp = this.button('Import saves', () => file.click(), 'ghost');
    imp.title = 'Only slots newer than your own are restored';
    return h('span', { class: 'save-io' }, status, exp, imp, file);
  }

  private zones(): HTMLElement {
    const list = Object.values(ZONES);
    return h('div', { class: 'panel wide' },
      h('h2', { text: 'Choose a zone' }),
      h('p', { class: 'lead', text: 'Each zone has its own landmarks, banner sites and Zone Warden.' }),
      h('div', { class: 'zone-grid' }, ...list.map((z) => this.zoneCard(z, () => {
        if (this.pendingSlot !== null) this.actions.newGame(this.pendingSlot, z.id);
        else this.actions.play('campaign', z.id);
        this.pendingSlot = null;
      }))),
      h('div', { class: 'stack row-end' }, this.back(this.pendingSlot !== null ? 'slots' : 'title')),
    );
  }

  private coop(): HTMLElement {
    const name = h('input', { class: 'field', value: this.settings.name, maxlength: 16, placeholder: 'Your name' }) as HTMLInputElement;
    const code = h('input', { class: 'field code', maxlength: 6, placeholder: 'ROOM' }) as HTMLInputElement;
    const mode = h('select', { class: 'field' },
      h('option', { value: 'campaign', text: 'Campaign' }),
      h('option', { value: 'endless', text: 'Endless Siege' }),
      h('option', { value: 'war', text: 'Banner War (PvP, teams)' }),
      h('option', { value: 'wanted', text: 'Wanted (PvP, hide and hunt)' }),
      h('option', { value: 'duel', text: 'Archery Duel (PvP, ranked 1v1)' }),
      h('option', { value: 'race', text: 'Yabusame Race (PvP, ranked, Yamato)' })) as HTMLSelectElement;
    const zone = h('select', { class: 'field' }, ...Object.values(ZONES).filter((z) => !DEMO || demoAllows(z.id)).map((z) =>
      h('option', { value: String(z.id), text: z.name, selected: z.id === this.selectedZone }))) as HTMLSelectElement;
    const saveName = (): void => {
      this.settings.name = sanitizeName(name.value);
      this.actions.settingsChanged();
    };
    this.status = h('div', { class: 'status' });
    const pub = h('input', { type: 'checkbox' }) as HTMLInputElement;
    const ded = h('input', { type: 'checkbox' }) as HTMLInputElement;
    const list = h('div', { class: 'room-list' }, h('p', { class: 'small', text: 'Looking for rooms…' }));
    const refresh = (): void => {
      void this.actions.browse().then((rooms) => {
        list.innerHTML = '';
        if (!rooms) list.append(h('p', { class: 'small', text: 'No game server reachable.' }));
        else if (!rooms.length) list.append(h('p', { class: 'small', text: 'No public rooms right now, host one!' }));
        for (const r of rooms ?? []) {
          list.append(h('button', { class: 'room-row', onclick: () => { saveName(); this.actions.click(); this.actions.join(r.code); } },
            h('b', { text: r.code }), h('span', { text: `${r.host} · ${MODE_NAMES[r.mode as GameMode] ?? 'Campaign'} · ${ZONES[r.zone as ZoneId]?.name ?? ''}` }),
            // Where the host plays from and their language (W4).
            h('span', { class: 'small', text: [r.region ? t(regionName(r.region)) : '', r.lang ? LANGUAGES.find((l) => l.id === r.lang)?.name ?? '' : ''].filter(Boolean).join(' · ') }),
            h('span', { text: `${r.players}/${r.max}` })));
        }
      });
    };
    refresh();
    return h('div', { class: 'panel' },
      h('h2', { text: 'Co-op Online' }),
      h('p', { class: 'lead', text: 'Up to 4 archers. The host simulates the Yakshas; if they leave, another player takes over seamlessly.' }),
      h('label', { class: 'row' }, h('span', { text: 'Name' }), name),
      this.actions.steam?.available() ? h('div', { class: 'card steam-card' },
        h('h3', { text: 'Play with Steam friends' }),
        h('p', { class: 'small', text: 'Host on this PC and invite friends from Steam. They join from your invite or from Join Game in their friends list. No server needed: Steam carries the connection.' }),
        this.button('Host and invite Steam friends', () => { saveName(); this.actions.steam!.host(mode.value as GameMode, Number(zone.value) as ZoneId); }, 'primary')) : null,
      h('div', { class: 'split' },
        h('div', { class: 'card' },
          h('h3', { text: 'Host a room' }),
          h('label', { class: 'row' }, h('span', { text: 'Mode' }), mode),
          h('label', { class: 'row' }, h('span', { text: 'Zone' }), zone),
          h('label', { class: 'row check' }, pub, h('span', { text: 'Public (listed in the server browser)' })),
          h('label', { class: 'row check' }, ded, h('span', { text: 'Dedicated server runs the Yakshas (Campaign / Endless)' })),
          this.button('Create room', () => { saveName(); this.actions.host(mode.value as GameMode, Number(zone.value) as ZoneId, pub.checked, ded.checked); }, 'primary'),
          this.button('Quick match', () => { saveName(); this.actions.quickMatch(mode.value as GameMode, Number(zone.value) as ZoneId); })),
        h('div', { class: 'card' },
          h('h3', { text: 'Join a room' }),
          h('label', { class: 'row' }, h('span', { text: 'Code' }), code),
          this.button('Join', () => {
            saveName();
            const c = sanitizeRoom(code.value);
            if (c.length < 4) this.setStatus('Enter the 4-letter room code.');
            else this.actions.join(c);
          }, 'primary'),
          this.button('Watch as spectator', () => {
            saveName();
            const c = sanitizeRoom(code.value);
            if (c.length < 4) this.setStatus('Enter the 4-letter room code.');
            else this.actions.join(c, true);
          }, 'ghost'),
          h('h3', { text: 'Public rooms' }), list,
          this.button('Refresh', () => refresh(), 'ghost'))),
      this.status,
      h('div', { class: 'stack row-end' }, this.back('title')),
    );
  }

  private wardrobe(): HTMLElement {
    const look = this.settings.look;
    const changed = (): void => this.actions.lookChanged(look);
    const inputs = new Map<keyof PlayerLook, HTMLInputElement>();
    const fields = LOOK_FIELDS.map(([key, label]) => {
      const inp = h('input', { type: 'color', value: String(look[key]) }) as HTMLInputElement;
      inp.addEventListener('input', () => {
        (look as unknown as Record<string, string>)[key] = inp.value;
        changed();
      });
      inputs.set(key, inp);
      return h('label', { class: 'swatch' }, inp, h('span', { text: label }));
    });
    const select = <T extends string>(label: string, key: 'hairStyle' | 'outfit' | 'capeStyle' | 'headgear' | 'face' | 'ears', options: readonly T[], names: Record<string, string>): HTMLElement => {
      const sel = h('select', { class: 'field' }, ...options.map((o) => h('option', { value: o, text: names[o] ?? o, selected: (look[key] ?? options[0]) === o }))) as HTMLSelectElement;
      sel.addEventListener('change', () => {
        (look as unknown as Record<string, string>)[key] = sel.value;
        changed();
      });
      return h('label', { class: 'row' }, h('span', { text: label }), sel);
    };
    // The face detail's colour (X6).
    const faceInp = h('input', { type: 'color', value: look.faceColor ?? '#c8281e' }) as HTMLInputElement;
    faceInp.addEventListener('input', () => {
      look.faceColor = faceInp.value;
      changed();
    });
    const faceColour = h('label', { class: 'row' }, h('span', { text: 'Face colour' }), faceInp);
    // The body: the figure built in the game (every style below applies), or a full 3D model with its own clothes.
    const bodySel = h('select', { class: 'field' },
      h('option', { value: '', text: 'Built in the game (styles below)', selected: !look.model }),
      ...BODY_MODELS.map((id) => h('option', { value: id, text: `${BODY_MODEL_NAMES[id]} (3D model)`, selected: look.model === id }))) as HTMLSelectElement;
    bodySel.addEventListener('change', () => {
      const v = bodySel.value;
      if ((BODY_MODELS as readonly string[]).includes(v)) look.model = v as BodyModel;
      else delete look.model;
      changed();
      this.show('wardrobe');
    });
    const bodyRow = h('label', { class: 'row' }, h('span', { text: 'Body' }), bodySel);
    const slider = (label: string, key: 'height' | 'build', min: number, max: number): HTMLElement => {
      const inp = h('input', { type: 'range', min, max, step: 0.01, value: String(look[key]) }) as HTMLInputElement;
      inp.addEventListener('input', () => {
        look[key] = Number(inp.value);
        changed();
      });
      return h('label', { class: 'row' }, h('span', { text: label }), inp);
    };
    const reactive = h('input', { type: 'checkbox' }) as HTMLInputElement;
    reactive.checked = look.inkReactive;
    reactive.addEventListener('change', () => {
      look.inkReactive = reactive.checked;
      changed();
    });
    const roster = HEROES.map((hero) => {
      const card = h('button', { class: `hero-card${this.settings.hero === hero.id ? ' selected' : ''}`, style: `--hero:${hero.look.cape}` },
        h('span', { class: 'hero-name', text: hero.name }),
        h('span', { class: 'hero-title', text: hero.title }),
        h('span', { class: 'hero-perk', text: hero.perkText }));
      card.title = hero.bio;
      card.addEventListener('click', () => {
        this.actions.click();
        this.settings.hero = hero.id;
        // The optional parts of a look go with the old hero (a worn model, ears, face marks).
        for (const k of ['model', 'face', 'faceColor', 'ears', 'barefoot', 'eyes', 'charm'] as const) delete look[k];
        Object.assign(look, structuredClone(hero.look));
        this.actions.settingsChanged();
        changed();
        this.show('wardrobe');
      });
      return card;
    });
    const current = HEROES.find((x) => x.id === this.settings.hero) ?? HEROES[0];
    const powerIds = (Object.keys(ABILITIES) as AbilityId[]).filter((id) => !ABILITIES[id].ultimate);
    const powerPick = [0, 1, 2].map((slot) => {
      const sel = h('select', { class: 'field' }, ...powerIds.map((id) =>
        h('option', { value: id, text: `${ABILITIES[id].icon} ${ABILITIES[id].name}`, selected: this.settings.loadout[slot] === id }))) as HTMLSelectElement;
      sel.addEventListener('change', () => {
        const next = this.settings.loadout.slice();
        // Swap if the power is already equipped in another slot.
        const other = next.indexOf(sel.value);
        if (other >= 0 && other !== slot) next[other] = next[slot];
        next[slot] = sel.value;
        this.settings.loadout = next;
        this.actions.settingsChanged();
        this.show('wardrobe');
      });
      const key = ['Z', 'R', 'T'][slot];
      // What the equipped power does, its cost and its cooldown (W1: there are nine to choose from now).
      const equipped = ABILITIES[this.settings.loadout[slot] as AbilityId];
      const about = equipped ? h('p', { class: 'lead small', text: `${equipped.description} · ${equipped.inkCost} ink · ${equipped.cooldown} s` }) : null;
      return h('div', {}, h('label', { class: 'row' }, h('span', { text: `Power ${slot + 1} (${key})` }), sel), ...(about ? [about] : []));
    });
    const stats = this.actions.petStats();
    const pets = PET_IDS.map((id) => {
      const def = PETS[id];
      const open = petUnlocked(id, stats);
      const card = h('button', { class: `pet-card${this.settings.pet === id ? ' selected' : ''}${open ? '' : ' locked'}` },
        h('span', { class: 'pet-icon', text: open ? def.icon : '🔒' }),
        h('span', { class: 'pet-name', text: def.name }),
        h('span', { class: 'pet-text', text: open ? def.text : def.unlock!.text })) as HTMLButtonElement;
      card.disabled = !open;
      card.addEventListener('click', () => {
        this.actions.click();
        this.settings.pet = id;
        this.actions.settingsChanged();
        this.show('wardrobe');
      });
      return card;
    });
    // Pet outfits: unlocked by playing (cities, festivals, rescues, wardens).
    const outfits = OUTFIT_IDS.map((id) => {
      const def = PET_OUTFITS[id];
      const open = outfitUnlocked(id, stats);
      const btn = h('button', { class: `pet-card outfit${this.settings.petOutfit === id ? ' selected' : ''}${open ? '' : ' locked'}` },
        h('span', { class: 'pet-name', text: def.name }),
        h('span', { class: 'pet-text', text: open ? (def.slot === 'head' ? 'Hat' : def.slot === 'neck' ? 'Neck' : '') : def.unlock!.text })) as HTMLButtonElement;
      btn.disabled = !open;
      btn.addEventListener('click', () => {
        this.actions.click();
        this.settings.petOutfit = id;
        this.actions.settingsChanged();
        this.show('wardrobe');
      });
      return btn;
    });
    return h('div', { class: 'panel side wardrobe' },
      h('h2', { text: 'Heroes & Wardrobe' }),
      h('p', { class: 'lead', text: current.bio }),
      h('div', { class: 'hero-grid' }, ...roster),
      h('h3', { text: 'Style' }),
      bodyRow,
      ...(look.model ? [h('p', { class: 'lead small', text: 'A 3D model wears its own hair, clothes and colours: the styles and dyes below apply to the figure built in the game.' })] : []),
      select('Hair', 'hairStyle', HAIR_STYLES, { bob: 'Bob', ponytail: 'Ponytail', long: 'Long', twin: 'Twin tails', short: 'Short crop', bun: 'Bun' }),
      select('Outfit', 'outfit', OUTFITS, { skirt: 'Pleated skirt', pants: 'Trousers & tabard', robe: 'Pilgrim robe', tunic: 'Ranger tunic', wrap: 'Village wrap', rags: 'Ragged tunic', drape: 'Shoulder drape', samurai: 'Lacquered armour' }),
      select('Cape', 'capeStyle', CAPE_STYLES, { long: 'Long cape', short: 'Short cape', scarf: 'Trailing scarf', none: 'None' }),
      select('Headgear', 'headgear', HEADGEAR, { none: 'None', circlet: 'Gold circlet', hood: 'Hood', mask: 'Raksha mask', hat: 'Straw hat', cap: 'Feathered cap', oni: 'Oni mask' }),
      select('Ears', 'ears', EARS, { round: 'Round ears', pointed: 'Pointed ears' }),
      select('Face', 'face', FACE_MARKS, { none: 'None', scar: 'Scar', paint: 'War paint', tattoo: 'Tattoo', freckles: 'Freckles' }),
      faceColour,
      slider('Height', 'height', 0.9, 1.1),
      slider('Build', 'build', 0.85, 1.2),
      h('h3', { text: 'Companion' }),
      h('div', { class: 'pet-grid' }, ...pets),
      h('p', { class: 'lead small', text: 'Outfit · [O] tap: send your pet where you look (it sniffs and barks) · hold: stay and keep watch' }),
      h('div', { class: 'pet-grid' }, ...outfits),
      h('h3', { text: 'Powers' }),
      ...powerPick,
      h('p', { class: 'lead small', text: `Ultimate (G): ${ABILITIES.thunder.icon} ${ABILITIES.thunder.name} · ${ABILITIES.thunder.description}` }),
      h('h3', { text: 'Dyes' }),
      h('div', { class: 'swatches' }, ...fields),
      h('label', { class: 'row check' }, reactive, h('span', { text: 'Ink-reactive cape (recolours with your active ink)' })),
      h('div', { class: 'stack row-end' }, this.back(this.returnTo)),
    );
  }

  private settingsScreen(): HTMLElement {
    const s = this.settings;
    // The language picker names every language in its own script (G25: CJK fonts load on demand).
    void allFonts();
    const changed = (): void => this.actions.settingsChanged();
    const slider = (label: string, key: keyof Settings, min: number, max: number, step: number): HTMLElement => {
      const val = h('span', { class: 'val' });
      const inp = h('input', { type: 'range', min, max, step, value: String(s[key]) }) as HTMLInputElement;
      const upd = (): void => { val.textContent = Number(inp.value).toFixed(step < 1 ? 2 : 0); };
      upd();
      inp.addEventListener('input', () => {
        (s as unknown as Record<string, number>)[key] = Number(inp.value);
        upd();
        changed();
      });
      return h('label', { class: 'row' }, h('span', { text: label }), inp, val);
    };
    const toggle = (label: string, key: keyof Settings): HTMLElement => {
      const inp = h('input', { type: 'checkbox' }) as HTMLInputElement;
      inp.checked = Boolean(s[key]);
      inp.addEventListener('change', () => {
        (s as unknown as Record<string, boolean>)[key] = inp.checked;
        changed();
      });
      return h('label', { class: 'row check' }, inp, h('span', { text: label }));
    };
    const quality = h('select', { class: 'field' }, ...(['verylow', 'low', 'medium', 'high', 'ultra'] as Quality[]).map((q) =>
      h('option', { value: q, text: QUALITY_NAMES[q], selected: s.quality === q }))) as HTMLSelectElement;
    quality.addEventListener('change', () => {
      s.quality = quality.value as Quality;
      changed();
    });
    // Frame-rate cap and the Steam Deck profile (G24).
    const frameCap = h('select', { class: 'field' }, ...FRAME_CAPS.map((c) =>
      h('option', { value: String(c), text: c ? `${c} FPS` : 'Uncapped', selected: s.frameCap === c }))) as HTMLSelectElement;
    frameCap.addEventListener('change', () => {
      s.frameCap = Number(frameCap.value);
      changed();
    });
    const deckBtn = h('button', { class: 'btn small ghost' }, 'Use the Steam Deck profile') as HTMLButtonElement;
    deckBtn.addEventListener('click', () => {
      Object.assign(s, DECK_PROFILE);
      changed();
      this.show('settings');
    });
    // Graphics card (K2): what was found, and a button to choose its profile again.
    const card = detectedGpu;
    const gpuRow = h('div', { class: 'row' }, h('span', { text: 'Graphics card' }),
      h('span', { class: 'muted', text: card ? `${card.label} · ${VENDOR_NAMES[card.vendor]} · ${t(TIER_QUALITY[card.tier][0].toUpperCase() + TIER_QUALITY[card.tier].slice(1))}` : t('Not detected') }));
    const gpuBtn = h('button', { class: 'btn small ghost' }, 'Pick the best settings for this card') as HTMLButtonElement;
    gpuBtn.disabled = !card;
    gpuBtn.addEventListener('click', () => {
      if (!card) return;
      Object.assign(s, gpuProfile(card, { width: screen.width, height: screen.height, dpr: window.devicePixelRatio || 1 }));
      s.gpuName = card.label;
      changed();
      this.show('settings');
    });
    const label = h('select', { class: 'field' },
      h('option', { value: 'yakshas', text: 'Yakshas', selected: s.enemyLabel === 'yakshas' }),
      h('option', { value: 'ogres', text: 'Ogres', selected: s.enemyLabel === 'ogres' })) as HTMLSelectElement;
    label.addEventListener('change', () => {
      s.enemyLabel = label.value as Settings['enemyLabel'];
      changed();
    });
    const SEASON_NAMES: Record<SeasonSetting, string> = { auto: 'Follow the calendar', spring: 'Always spring', summer: 'Always summer', autumn: 'Always autumn', winter: 'Always winter' };
    const season = h('select', { class: 'field' }, ...SEASON_SETTINGS.map((m) =>
      h('option', { value: m, text: SEASON_NAMES[m], selected: s.season === m }))) as HTMLSelectElement;
    season.addEventListener('change', () => {
      s.season = season.value as SeasonSetting;
      changed();
    });
    const CUT_NAMES: Record<CutsceneSetting, string> = { all: 'All scenes', story: 'Story scenes only', off: 'Off (replay from the journal)' };
    const cuts = h('select', { class: 'field' }, ...CUTSCENE_SETTINGS.map((m) =>
      h('option', { value: m, text: CUT_NAMES[m], selected: s.cutscenes === m }))) as HTMLSelectElement;
    cuts.addEventListener('change', () => {
      s.cutscenes = cuts.value as CutsceneSetting;
      changed();
    });
    const cvd = h('select', { class: 'field' }, ...COLOR_BLIND_MODES.map((m) =>
      h('option', { value: m, text: m === 'off' ? 'Off' : m[0].toUpperCase() + m.slice(1), selected: s.colorBlind === m }))) as HTMLSelectElement;
    cvd.addEventListener('change', () => {
      s.colorBlind = cvd.value as ColorBlind;
      changed();
    });
    const rendererSel = h('select', { class: 'field' },
      h('option', { value: 'webgl', text: 'WebGL2 (full detail)', selected: s.renderer === 'webgl' }),
      h('option', { value: 'webgpu', text: 'WebGPU (experimental)', selected: s.renderer === 'webgpu' })) as HTMLSelectElement;
    rendererSel.addEventListener('change', () => {
      s.renderer = rendererSel.value as RendererSetting;
      changed();
    });
    // Gyro aiming (L2).
    const GYRO_NAMES: Record<GyroSetting, string> = { auto: 'Auto (unless Steam Input has it)', on: 'On', off: 'Off' };
    const gyroSel = h('select', { class: 'field' }, ...GYRO_SETTINGS.map((m) =>
      h('option', { value: m, text: GYRO_NAMES[m], selected: s.gyro === m }))) as HTMLSelectElement;
    gyroSel.addEventListener('change', () => {
      s.gyro = gyroSel.value as GyroSetting;
      changed();
    });
    const gyroStatus = h('span', { class: 'muted', text: this.actions.gyro?.status() ?? 'No motion controller found' });
    const gyroBtn = this.actions.gyro?.canRequest() ? this.button('Connect a controller for gyro', () => {
      void this.actions.gyro!.request().then(() => { gyroStatus.textContent = t(this.actions.gyro!.status()); });
    }, 'ghost') : null;
    const TOUCH_NAMES: Record<TouchSetting, string> = { auto: 'On touch screens', on: 'Always', off: 'Never' };
    const touchSel = h('select', { class: 'field' }, ...TOUCH_SETTINGS.map((m) =>
      h('option', { value: m, text: TOUCH_NAMES[m], selected: s.touchControls === m }))) as HTMLSelectElement;
    touchSel.addEventListener('change', () => {
      s.touchControls = touchSel.value as TouchSetting;
      changed();
    });
    // The Living World (R1): how the world is drawn, switched live.
    const lookSel = h('select', { class: 'field' }, ...LOOKS.map((l) => h('option', { value: l, text: LOOK_NAMES[l], selected: s.worldLook === l }))) as HTMLSelectElement;
    lookSel.addEventListener('change', () => {
      s.worldLook = isLook(lookSel.value) ? lookSel.value : 'ink';
      changed();
    });
    // The title screen's backdrop: the live world behind the menu, or the illustrated key art, animated.
    const artSel = h('select', { class: 'field' }, ...(['live', 'illustrated'] as const).map((v) => h('option', { value: v, text: t(v === 'live' ? 'Live world' : 'Illustrated (animated)'), selected: s.menuArt === v }))) as HTMLSelectElement;
    artSel.addEventListener('change', () => {
      s.menuArt = artSel.value === 'illustrated' ? 'illustrated' : 'live';
      changed();
    });
    // Character style (V6): slender scroll figures or chunky ones.
    const styleSel = h('select', { class: 'field' }, ...(['chunky', 'classic'] as const).map((v) => h('option', { value: v, text: t(v === 'chunky' ? 'Chunky' : 'Classic'), selected: s.characterStyle === v }))) as HTMLSelectElement;
    styleSel.addEventListener('change', () => {
      s.characterStyle = styleSel.value === 'classic' ? 'classic' : 'chunky';
      changed();
    });
    // The hero's ranged weapon (W3): the ink bow, or a musket or pistol in its place.
    const rangedSel = h('select', { class: 'field' }, ...RANGED.map((v) => h('option', { value: v, text: t(v === 'bow' ? 'Ink bow' : GUNS[v].name), selected: s.ranged === v }))) as HTMLSelectElement;
    rangedSel.addEventListener('change', () => {
      s.ranged = isRanged(rangedSel.value) ? rangedSel.value : 'bow';
      changed();
    });
    // Rules (R4): Story, Classic or Immersive, with what each one means under it.
    const rulesHint = h('p', { class: 'small', text: t(RULE_HINTS[s.rules]) });
    const rulesSel = h('select', { class: 'field' }, ...RULESETS.map((r) => h('option', { value: r, text: t(RULE_NAMES[r]), selected: s.rules === r }))) as HTMLSelectElement;
    rulesSel.addEventListener('change', () => {
      s.rules = isRuleset(rulesSel.value) ? rulesSel.value : 'classic';
      rulesHint.textContent = t(RULE_HINTS[s.rules]);
      changed();
    });
    // Matchmaking region (W4): automatic (from the time zone) or chosen.
    const regionSel = h('select', { class: 'field' },
      h('option', { value: 'auto', text: t(`Automatic (${t(regionName(detectRegion()))})`), selected: s.onlineRegion === 'auto' }),
      ...REGIONS.map((r) => h('option', { value: r.id, text: t(r.name), selected: s.onlineRegion === r.id }))) as HTMLSelectElement;
    regionSel.addEventListener('change', () => {
      s.onlineRegion = regionSel.value;
      changed();
    });
    // Cutscene voices (W1): the interface language when it is voiced, or always English.
    const voiceLangSel = h('select', { class: 'field' },
      h('option', { value: 'auto', text: 'Your language (English where not voiced)', selected: s.voiceLanguage === 'auto' }),
      h('option', { value: 'en', text: 'English', selected: s.voiceLanguage === 'en' })) as HTMLSelectElement;
    voiceLangSel.addEventListener('change', () => {
      s.voiceLanguage = voiceLangSel.value === 'en' ? 'en' : 'auto';
      changed();
    });
    const lang = h('select', { class: 'field', 'data-no-i18n': '' }, ...LANGUAGES.map((l) =>
      h('option', { value: l.id, text: l.name, selected: s.language === l.id }))) as HTMLSelectElement;
    lang.addEventListener('change', () => {
      s.language = lang.value as Lang;
      changed();
      this.show('settings');
    });
    return h('div', { class: 'panel wide' },
      h('h2', { text: 'Settings' }),
      h('label', { class: 'row' }, h('span', { text: 'Language' }), lang),
      h('div', { class: 'cols' },
        h('div', {},
          h('h3', { text: 'Camera & controls' }),
          slider('Mouse sensitivity', 'mouseSensitivity', 0.2, 3, 0.05),
          slider('Gamepad sensitivity', 'padSensitivity', 0.2, 3, 0.05),
          slider('Field of view', 'fov', 50, 100, 1),
          toggle('Invert Y', 'invertY'),
          h('label', { class: 'row' }, h('span', { text: 'Gyro aiming' }), gyroSel),
          h('div', { class: 'row' }, h('span', { text: 'Motion controller' }), gyroStatus),
          gyroBtn ? h('div', { class: 'stack row-end' }, gyroBtn) : null,
          slider('Gyro sensitivity', 'gyroSensitivity', 0.25, 3, 0.05),
          toggle('Gyro only while aiming', 'gyroAimOnly'),
          toggle('Invert gyro left / right', 'gyroInvertX'),
          toggle('Invert gyro up / down', 'gyroInvertY'),
          slider('Controller rumble', 'rumble', 0, 1, 0.05),
          toggle('First-person view (V)', 'firstPerson'),
          toggle('Camera shake', 'cameraShake'),
          toggle('Head bob (first person)', 'headBob'),
          toggle('Aim assist (gamepad and touch)', 'aimAssist'),
          h('h3', { text: 'Touch controls' }),
          h('label', { class: 'row' }, h('span', { text: 'On-screen controls' }), touchSel),
          slider('Button size', 'touchScale', 0.6, 1.6, 0.05),
          slider('Button opacity', 'touchOpacity', 0.2, 1, 0.05),
          slider('Touch look speed', 'touchSensitivity', 0.2, 3, 0.05),
          toggle('Left-handed layout (buttons on the left)', 'touchLefty'),
          h('h3', { text: 'Audio' }),
          slider('Master', 'masterVolume', 0, 1, 0.05),
          slider('Music', 'musicVolume', 0, 1, 0.05),
          slider('Effects', 'sfxVolume', 0, 1, 0.05),
          slider('Voices', 'voiceVolume', 0, 1, 0.05),
          toggle('Spoken voice lines', 'voices'),
          toggle('Mute when the game is in the background', 'muteInBackground'),
          toggle('Pause when the game loses focus', 'pauseOnFocusLoss'),
          h('label', { class: 'row' }, h('span', { text: 'Voice language' }), voiceLangSel),
          h('h3', { text: 'Online' }),
          h('label', { class: 'row' }, h('span', { text: 'Online region' }), regionSel),
          h('p', { class: 'small', text: 'Quick match puts you with players near you who share your language.' }),
          toggle('Adaptive soundtrack', 'adaptiveMusic')),
        h('div', {},
          this.updatesBlock(),
          this.troubleshooting(),
          h('h3', { text: 'Graphics' }),
          h('label', { class: 'row' }, h('span', { text: 'Quality (reload to apply grass)' }), quality),
          h('label', { class: 'row' }, h('span', { text: 'Look' }), lookSel),
          h('label', { class: 'row' }, h('span', { text: 'Character style' }), styleSel),
          h('label', { class: 'row' }, h('span', { text: 'Title screen' }), artSel),
          h('label', { class: 'row' }, h('span', { text: 'Ranged weapon' }), rangedSel),
          h('p', { class: 'small', text: 'The Living World: keep the ink scroll, or let the world be painted or real. Realistic is a preview.' }),
          h('label', { class: 'row' }, h('span', { text: 'Renderer (reload to apply)' }), rendererSel),
          gpuRow,
          h('div', { class: 'stack row-end' }, gpuBtn),
          slider('Render scale', 'renderScale', 0.5, 1.5, 0.05),
          slider('Sharpness', 'sharpness', 0, 1, 0.05),
          toggle('Dynamic resolution (holds 60 FPS)', 'dynamicResolution'),
          toggle('Light effects (sun shafts, soft shadows, water reflections)', 'lightFx'),
          h('label', { class: 'row' }, h('span', { text: 'Frame rate cap' }), frameCap),
          h('div', { class: 'stack row-end' }, deckBtn),
          toggle('Shadows', 'shadows'),
          slider('Ink outlines', 'outlines', 0, 1.5, 0.05),
          slider('Paper grain', 'grain', 0, 2, 0.05),
          toggle('Speed lines', 'speedLines'),
          toggle('Dynamic weather', 'weather'),
          slider('Crowd density (cities)', 'crowdDensity', 0, 2, 0.1),
          h('label', { class: 'row' }, h('span', { text: 'Seasons' }), season),
          toggle('Kill-cam replays (solo)', 'killCam'),
          h('label', { class: 'row check' }, (() => {
            const inp = h('input', { type: 'checkbox' }) as HTMLInputElement;
            inp.checked = s.arrowCam === 'on';
            inp.addEventListener('change', () => { s.arrowCam = inp.checked ? 'on' : 'off'; changed(); });
            return inp;
          })(), h('span', { text: 'Arrow cam: ride long headshots and wave-ending shots' })),
          toggle('Day / night cycle', 'dayCycle'),
          h('h3', { text: 'Interface' }),
          toggle('Damage numbers', 'damageNumbers'),
          toggle('Field-guide hints', 'hints'),
          toggle('Allies fight beside you', 'allies'),
          toggle('Show FPS', 'showFps'),
          h('label', { class: 'row' }, h('span', { text: 'Enemy name' }), label),
          h('h3', { text: 'Accessibility' }),
          h('label', { class: 'row' }, h('span', { text: 'Colour-blind filter' }), cvd),
          slider('UI scale', 'uiScale', 0.75, 1.5, 0.05),
          toggle('Sound captions', 'soundCaptions'),
          h('label', { class: 'row' }, h('span', { text: 'Cutscenes' }), cuts),
          slider('Subtitle size', 'subtitleSize', 0.8, 1.6, 0.05),
          toggle('Subtitle backdrop', 'subtitleBackdrop'),
          toggle('Toggle sprint (instead of hold)', 'sprintToggle'),
          toggle('Toggle aim (instead of hold)', 'aimToggle'),
          toggle('Reduced motion (no shake, bob, speed lines, flashes)', 'reducedMotion'),
          toggle('Readable fonts', 'readableFont'),
          h('h3', { text: 'Assists' }),
          h('label', { class: 'row' }, h('span', { text: 'Rules' }), rulesSel),
          rulesHint,
          h('p', { class: 'small', text: 'Tune each part of the challenge on its own. None of these touch PvP.' }),
          slider('Aim assist strength', 'aimAssistStrength', 0, 1, 0.05),
          slider('Stealth leniency (slower to be noticed)', 'stealthLeniency', 0.5, 2.5, 0.1),
          slider('Damage taken', 'damageScale', 0.25, 1.5, 0.05),
          slider('Timer leniency (missions and events)', 'timerLeniency', 1, 2, 0.05),
          slider('Perfect-draw window', 'perfectWindowScale', 1, 3, 0.1),
          h('h3', { text: 'Streaming' }),
          (() => {
            const ch = h('input', { class: 'field', value: this.settings.twitchChannel, maxlength: 25, placeholder: 'twitch channel' }) as HTMLInputElement;
            return h('div', { class: 'row' }, ch,
              this.button('Connect chat', () => { this.settings.twitchChannel = ch.value.trim(); this.actions.settingsChanged(); this.actions.stream(ch.value); }),
              this.button('Stop', () => this.actions.stream(null), 'ghost'));
          })(),
          h('p', { class: 'small', text: 'Reads public chat anonymously. Viewers type !1, !2 or !3 to vote in Chat decides polls.' }),
          toggle('Hide room codes on screen', 'hideRoomCodes'),
          h('h3', { text: 'Privacy' }),
          toggle('Send crash reports', 'shareErrors'),
          toggle('Send anonymous gameplay stats', 'shareAnalytics'),
          h('p', { class: 'small', text: 'Both are off unless you turn them on. Reports hold an anonymous random id, the game version, device basics and gameplay events, never your name, chat or room codes.' }),
          (() => {
            const copy: HTMLButtonElement = this.button('Copy error report', () => {
              const say = (msg: string): void => { copy.textContent = t(msg); };
              const text = this.actions.errorReport();
              if (navigator.clipboard) void navigator.clipboard.writeText(text).then(() => say('Copied'), () => say('Clipboard unavailable'));
              else say('Clipboard unavailable');
            });
            const reset: HTMLButtonElement = this.button('Reset anonymous id', () => { this.actions.resetTelemetryId(); reset.textContent = t('Done'); }, 'ghost');
            return h('div', { class: 'row' }, copy, reset);
          })())),
      h('div', { class: 'stack row-end' }, this.back(this.returnTo)),
    );
  }

  /** Settings › Troubleshooting (H2–H4): crashes, lag and getting stuck. */
  private troubleshooting(): HTMLElement | null {
    const tr = this.actions.trouble;
    if (!tr) return null;
    const status = h('p', { class: 'small trouble-status' });
    const say = (text: string): void => { status.textContent = t(text); };
    const auto = h('input', { type: 'checkbox' }) as HTMLInputElement;
    auto.checked = this.settings.autoTune;
    auto.addEventListener('change', () => { this.settings.autoTune = auto.checked; this.actions.settingsChanged(); });
    const paused = tr.paused();
    const diag: HTMLButtonElement = this.button('Copy diagnostics', () => {
      const text = tr.diagnostics();
      if (navigator.clipboard) void navigator.clipboard.writeText(text).then(() => say('Diagnostics copied, paste them into your bug report'), () => say('Clipboard unavailable'));
      else say('Clipboard unavailable');
    }, 'ghost');
    return h('div', { class: 'trouble' },
      h('h3', { text: 'Troubleshooting' }),
      tr.safeMode() ? h('p', { class: 'small trouble-safe', text: 'Safe Mode is on: light graphics for this session only.' }) : null,
      paused.length ? h('p', { class: 'small', text: `Paused after errors: ${paused.join(', ')}` }) : null,
      h('label', { class: 'row check' }, auto, h('span', { text: 'Lower graphics automatically when the game runs slowly' })),
      h('div', { class: 'row wrap' },
        this.button('Fix lag now', () => { say(tr.fixLag()); }),
        this.button('Reset graphics', () => { say(tr.resetGraphics()); }, 'ghost'),
        tr.unstuck ? this.button('Get unstuck', () => { say(tr.unstuck!()); }) : null,
        tr.resetMission ? this.button('Restart current mission', () => { say(tr.resetMission!()); }, 'ghost') : null),
      h('div', { class: 'row wrap' },
        tr.safeMode()
          ? this.button('Leave Safe Mode', () => tr.restart(false))
          : this.button('Restart in Safe Mode', () => tr.restart(true), 'ghost'),
        tr.safeMode() ? this.button('Keep these settings', () => { tr.keepSafe(); say('Safe Mode settings are now your own'); }, 'ghost') : null,
        this.button('Check saves', () => { say(tr.checkSaves()); }, 'ghost'),
        diag,
        tr.openLogs ? this.button('Open log folder', () => tr.openLogs!(), 'ghost') : null),
      status);
  }

  private controls(): HTMLElement {
    const list = h('div', { class: 'binds' });
    const render = (): void => {
      list.innerHTML = '';
      for (const action of Object.keys(ACTION_LABELS) as Action[]) {
        const keys = this.settings.bindings[action];
        const btn = h('button', { class: 'bind', text: keys.map(keyLabel).join(' / ') || '-' });
        btn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          btn.textContent = 'Press a key…';
          btn.classList.add('listening');
          // Defer so this click doesn't bind as Mouse0.
          window.setTimeout(() => this.input.captureNext((code) => {
            if (code !== 'Escape') {
              // Remove the key from other actions to avoid conflicts.
              for (const a of Object.keys(this.settings.bindings) as Action[]) {
                this.settings.bindings[a] = this.settings.bindings[a].filter((k) => k !== code);
              }
              this.settings.bindings[action] = [code];
            }
            this.input.bindings = this.settings.bindings;
            this.actions.settingsChanged();
            render();
          }), 0);
        });
        list.append(h('div', { class: 'bind-row' }, h('span', { text: ACTION_LABELS[action] }), btn));
      }
    };
    render();
    return h('div', { class: 'panel wide' },
      h('h2', { text: 'Controls' }),
      h('p', { class: 'lead', text: 'Click a binding, then press a key or mouse button (Esc cancels).' }),
      h('h3', { text: 'Layout' }),
      h('div', { class: 'chips' }, ...CONTROL_LAYOUTS.map((l) => h('button', {
        class: `btn chip${this.settings.layout === l.id ? ' on' : ''}`,
        title: l.text,
        onclick: () => {
          this.settings.layout = l.id;
          this.settings.bindings = layoutBindings(l.id);
          this.input.bindings = this.settings.bindings;
          this.actions.settingsChanged();
          this.show('controls');
        },
      }, l.name))),
      h('p', { class: 'small', text: CONTROL_LAYOUTS.find((l) => l.id === this.settings.layout)?.text ?? '' }),
      list,
      h('h3', { text: 'Gamepad & Steam Deck' }),
      h('p', { class: 'lead small', text: 'Hold LB for the second layer: face buttons cast powers, the D-pad uses items and opens the emote wheel (aim it with the right stick). In menus: D-pad moves, A selects, B goes back. On the map: left stick pans, triggers zoom, A drops a waypoint.' }),
      h('p', { class: 'lead small', text: 'Hold View for the stealth tools: whistle, throw a stone, command your pet. Tap View on its own for the map.' }),
      this.padGlyphPicker(),
      h('div', { class: 'pad-grid' }, ...(Object.keys(ACTION_LABELS) as Action[])
        .filter((a) => PAD_GLYPHS[a] && !['back', 'left', 'right', 'inventory', 'journal'].includes(a))
        .map((a) => h('div', { class: 'bind-row' }, h('span', { text: a === 'forward' ? 'Move' : ACTION_LABELS[a] }),
          h('b', { class: 'pad-glyph', text: styleGlyph(PAD_GLYPHS[a]!, resolvePadStyle(this.settings.padGlyphs, this.input.padId)) })))),
      h('div', { class: 'stack row-end' },
        this.button('Reset to defaults', () => {
          this.settings.bindings = structuredClone(DEFAULT_BINDINGS);
          this.settings.layout = 'standard';
          this.input.bindings = this.settings.bindings;
          this.actions.settingsChanged();
          this.show('controls');
        }, 'ghost'),
        this.back(this.returnTo)),
    );
  }

  /** Button names: follow the connected controller, or force Xbox / PlayStation / Nintendo. */
  private padGlyphPicker(): HTMLElement {
    const names: Record<PadGlyphSetting, string> = { auto: 'Match my controller', xbox: 'Xbox / Steam Deck', playstation: 'PlayStation', nintendo: 'Nintendo' };
    const sel = h('select', { class: 'field' }, ...PAD_GLYPH_SETTINGS.map((v) => h('option', { value: v, text: names[v], selected: this.settings.padGlyphs === v }))) as HTMLSelectElement;
    sel.addEventListener('change', () => {
      this.settings.padGlyphs = sel.value as PadGlyphSetting;
      this.actions.settingsChanged();
      this.show('controls');
    });
    return h('label', { class: 'row' }, h('span', { text: 'Button prompts' }), sel);
  }

  private pause(): HTMLElement {
    return h('div', { class: 'pause-wrap' }, h('div', { class: 'panel center' },
      h('h1', { class: 'logo small', text: 'PAUSED' }),
      h('div', { class: 'stack' },
        this.button('Resume', () => this.actions.resume(), 'primary'),
        this.button('Inventory', () => this.actions.inventory()),
        this.button('Journal', () => this.actions.journal()),
        this.actions.levelMap ? this.button('Level map', () => { this.returnTo = 'pause'; this.show('levels'); }) : null,
        this.button('Hero Skills', () => this.actions.skills()),
        this.button('Challenges', () => this.actions.challenges()),
        this.actions.events ? this.button('Events', () => this.actions.events!()) : null,
        this.button('Achievements & Codex', () => this.actions.codex()),
        this.tutorialActive ? this.button('Skip tutorial', () => this.actions.skipTutorial(), 'ghost') : null,
        this.button('Map', () => this.actions.map()),
        this.button('Photo mode', () => this.actions.photo()),
        this.player2Button(),
        this.actions.trouble?.unstuck ? this.button('Get unstuck', () => { this.actions.trouble?.unstuck?.(); this.actions.resume(); }) : null,
        this.button('Wardrobe', () => { this.returnTo = 'pause'; this.show('wardrobe'); }),
        this.button('Settings', () => { this.returnTo = 'pause'; this.show('settings'); }),
        this.button('Controls', () => { this.returnTo = 'pause'; this.show('controls'); }),
        this.actions.steam?.hosting() ? this.button('Invite Steam friends', () => this.actions.steam!.invite()) : null,
        this.actions.invite() ? this.button('Copy invite link', () => {
          const link = this.actions.invite()!;
          void navigator.clipboard?.writeText(link).catch(() => undefined);
          this.setStatus(`Invite link copied: ${link}`);
        }) : null,
        this.button('Leave to title', () => this.actions.quit(), 'ghost'))),
      studioMark('pause-mark'));
  }

  /** The level map (H9): every level by act, with stars, best time and what is next. */
  private levelsScreen(): HTMLElement {
    const v = this.actions.levelMap?.();
    const back = this.back(this.inGame ? 'pause' : 'title');
    if (!v) return h('div', { class: 'panel' }, back);
    const clock = (s: number): string => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
    const stars = (n: number): string => '★'.repeat(n) + '☆'.repeat(3 - n);
    const acts = [...new Set(v.rows.map((r) => r.act))];
    const card = (r: LevelMapView['rows'][number]): HTMLElement => h('div', { class: `lvl-card ${r.state}${r.boss ? ' lvl-boss' : ''}`, title: `${r.zone} · ${r.steps} checkpoints · par ${r.par} min` },
      h('span', { class: 'lvl-n', text: String(r.n) }),
      h('span', { class: 'lvl-title', text: r.state === 'locked' ? '🔒' : r.title }),
      h('span', { class: 'lvl-stars', text: r.state === 'locked' ? '' : `${stars(r.stars)}${r.seal ? ' ✦' : ''}` }),
      h('span', { class: 'lvl-best', text: r.state === 'current' ? 'Now playing' : r.best ? clock(r.best) : '' }));
    return h('div', { class: 'panel wide levels' },
      h('h2', { text: 'Level map' }),
      h('p', { class: 'lead', text: `${v.stars} / ${v.max} ★ · ${v.seals} / ${v.rows.length} ✦ ink seals · ${v.chests} star chests opened · ${15 - (v.stars % 15)} ★ to the next chest` }),
      h('div', { class: 'lvl-act' }, h('h3', { text: 'Training' }), h('div', { class: 'lvl-row' },
        h('div', { class: `lvl-card ${v.training ? 'done' : 'current'}` }, h('span', { class: 'lvl-n', text: '0' }), h('span', { class: 'lvl-title', text: 'Training' }), h('span', { class: 'lvl-stars', text: v.training ? '✓' : '' })))),
      ...acts.map((a) => h('div', { class: 'lvl-act' },
        h('h3', { text: `Act ${a}` }),
        h('div', { class: 'lvl-row' }, ...v.rows.filter((r) => r.act === a).map(card)))),
      h('p', { class: 'small', text: 'Stars: finish · beat the par time · never banished. Missed a star? New Game+ replays every level and keeps your best. ✦ Each level also hides an ink seal somewhere in its land, some sit on rock tops.' }),
      h('div', { class: 'stack row-end' }, back));
  }

  /** Show What's new: every version, or the ones an update just brought (I2). */
  showWhatsNew(entries: readonly ChangelogEntry[], updated: boolean, back: Screen = 'title'): void {
    this.news = { entries: entries.length ? entries : CHANGELOG, updated, back };
    this.show('whatsnew');
  }

  private whatsNewScreen(): HTMLElement {
    const { entries, updated, back } = this.news;
    return h('div', { class: 'panel whatsnew' },
      h('h2', { text: updated ? `Updated to version ${entries[0].version}` : "What's new" }),
      ...entries.map((e) => h('section', { class: 'news-entry' },
        h('h3', {}, h('span', { text: `Version ${e.version}` }), h('small', { text: ` · ${e.date}` })),
        h('p', { class: 'lead', text: e.title }),
        h('ul', {}, ...e.items.map((item) => h('li', { text: item }))))),
      h('div', { class: 'stack row-end' }, this.button(updated ? 'Play' : '‹ Back', () => this.show(back), updated ? 'primary' : '')));
  }

  /** The updater's status changed (I2): refresh what is on screen without rebuilding it. */
  onUpdateStatus(status: UpdateStatus | null): void {
    this.update = status;
    if (this.updateEls.line?.isConnected) this.updateEls.line.textContent = t(updateLine(status));
    if (this.updateEls.actions?.isConnected) this.fillUpdateActions(this.updateEls.actions);
    const banner = this.updateEls.banner;
    if (banner?.isConnected) banner.replaceWith(this.updateBanner() ?? h('span'));
    else if (this.screen === 'title' && status?.state === 'ready') this.root.querySelector('.stack')?.before(this.updateBanner() ?? h('span'));
  }

  /** Title screen: a downloaded update and a restart button. */
  private updateBanner(): HTMLElement | null {
    const u = this.update;
    if (!this.actions.updates || u?.state !== 'ready') return null;
    const el = h('div', { class: 'update-ready' },
      h('span', { text: `⬆ ${t(`Version ${u.version} is ready: restart to update`)}` }),
      this.button('Restart to update', () => this.actions.updates?.install(), 'primary'));
    this.updateEls.banner = el;
    return el;
  }

  /** Settings › Updates (desktop only). */
  private updatesBlock(): HTMLElement | null {
    const up = this.actions.updates;
    if (!up) return null;
    const status = up.status();
    this.update = status;
    const auto = h('input', { type: 'checkbox' }) as HTMLInputElement;
    auto.checked = status?.auto !== false;
    auto.disabled = !status || status.state === 'off';
    auto.addEventListener('change', () => up.setAuto(auto.checked));
    const line = h('p', { class: 'small update-line', text: t(updateLine(status)) });
    const actions = h('div', { class: 'row wrap' });
    this.updateEls.line = line;
    this.updateEls.actions = actions;
    this.fillUpdateActions(actions);
    return h('div', { class: 'updates' },
      h('h3', { text: 'Updates' }),
      line,
      h('label', { class: 'row check' }, auto, h('span', { text: 'Download updates automatically' })),
      actions);
  }

  private fillUpdateActions(box: HTMLElement): void {
    const up = this.actions.updates;
    const st = this.update?.state;
    box.innerHTML = '';
    if (!up || !st || st === 'off') return;
    if (st === 'ready') box.append(this.button('Restart to update', () => up.install(), 'primary'));
    else if (st === 'available') box.append(this.button('Download update', () => up.download()));
    else box.append(this.button('Check for updates', () => up.check(), 'ghost'));
    box.append(this.button("What's new", () => this.showWhatsNew(CHANGELOG, false, 'settings'), 'ghost'));
    translateTree(box);
  }

  /** Who made the game (H1). */
  private credits(): HTMLElement {
    const line = (role: string, who: string): HTMLElement => h('div', { class: 'credit-line' }, h('span', { class: 'credit-role', text: role }), h('b', { text: who }));
    return h('div', { class: 'panel center credits' },
      studioLogo('credits-logo'),
      h('p', { class: 'lead', text: 'presents' }),
      h('h1', { class: 'logo small', text: 'HELARROW' }),
      h('div', { class: 'credit-list' },
        line('Developed by', STUDIO),
        line('Published by', STUDIO),
        line('Made in', 'Sri Lanka'),
        line('Built with', 'Three.js, TypeScript, Vite and Electron'),
        line('Fonts', 'Bangers, Permanent Marker and Noto Sans'),
        line('Character motion', 'Quaternius (CC0)'),
        line('Recorded sounds', 'Kenney (CC0)'),
        line('Voices', 'Kokoro-82M')),
      h('p', { class: 'small', text: 'Thank you for playing. Ayubowan!' }),
      h('p', { class: 'small', text: `© ${new Date().getFullYear()} ${STUDIO}. All rights reserved.` }),
      h('div', { class: 'stack row-end' }, this.back('title')));
  }
}

/** The brush-drawn bow with its red arrow, beside the logo on the illustrated title. */
function bowMark(): HTMLElement {
  const el = document.createElement('span');
  el.className = 'bow-mark';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = '<svg viewBox="0 0 120 150" xmlns="http://www.w3.org/2000/svg">'
    + '<path d="M70 6 C 20 30, 18 120, 70 144" fill="none" stroke="#111" stroke-width="7" stroke-linecap="round"/>'
    + '<path d="M70 6 C 52 40, 46 62, 58 75 C 46 88, 52 110, 70 144" fill="none" stroke="#111" stroke-width="2.5" opacity="0.85"/>'
    + '<path d="M4 75 L 104 75" stroke="#d8202e" stroke-width="5" stroke-linecap="round"/>'
    + '<path d="M104 75 L 90 67 L 92 75 L 90 83 Z" fill="#d8202e"/>'
    + '<path d="M4 75 L 14 66 M4 75 L 14 84 M12 75 L 22 66 M12 75 L 22 84" stroke="#d8202e" stroke-width="3" stroke-linecap="round"/>'
    + '</svg>';
  return el;
}
