import * as THREE from 'three';
import { h } from './dom';
import { Minimap, Compass } from './MapView';
import { INKS, type InkId } from '../../shared/inks';
import { t as tr, translateTree } from '../i18n';
import { WEAPONS, type WeaponId } from '../../shared/weapons';

interface DamageNumber {
  el: HTMLDivElement;
  pos: THREE.Vector3;
  life: number;
}

export interface PartyEntry {
  id: string;
  name: string;
  health: number;
  downed: boolean;
}

/**
 * In-game HUD (README §17). Layout follows the reference: health bar top
 * left, kill counter and team meter top right, four slanted ink slots
 * bottom centre, reticle only while aiming.
 */
export class Hud {
  readonly root: HTMLDivElement;
  readonly labels: HTMLDivElement;
  readonly minimap: Minimap;
  readonly compass: Compass;
  private readonly health: HTMLDivElement;
  private readonly healthGhost: HTMLDivElement;
  private readonly stamina: HTMLDivElement;
  private readonly staminaWrap: HTMLDivElement;
  private readonly breath: HTMLDivElement;
  private readonly breathWrap: HTMLDivElement;
  private readonly inkBar: HTMLDivElement;
  private readonly kills: HTMLDivElement;
  private readonly team: HTMLDivElement;
  private readonly teamFill: HTMLDivElement;
  private readonly objective: HTMLDivElement;
  /** Level strip (H9): "LEVEL 7 · STEP 2/3", checkpoint dots and the clock against par. */
  private readonly levelStrip: HTMLDivElement;
  private stripKey = '';
  private readonly netInfo: HTMLDivElement;
  private readonly slots: HTMLDivElement[] = [];
  private readonly weaponBar = h('div', { class: 'weapon-bar' });
  private weaponKey = '';
  private readonly reticle: HTMLDivElement;
  private readonly reticleRing: HTMLDivElement;
  private readonly hitmarker: HTMLDivElement;
  private readonly banner: HTMLDivElement;
  private readonly bannerSub: HTMLDivElement;
  private readonly prompt: HTMLDivElement;
  private readonly toasts: HTMLDivElement;
  private readonly bossWrap: HTMLDivElement;
  private readonly bossName: HTMLDivElement;
  private readonly bossFill: HTMLDivElement;
  private readonly party: HTMLDivElement;
  private readonly feed: HTMLDivElement;
  private readonly downed: HTMLDivElement;
  private readonly fps: HTMLDivElement;
  private readonly speedo: HTMLDivElement;
  /** Wind gauge while aiming (D3): an arrow showing which way the wind pushes your shot, and how hard. */
  private readonly windEl: HTMLDivElement;
  private readonly quick: HTMLDivElement;
  private readonly dialogEl: HTMLDivElement;
  /** The dialog's source HTML (its DOM holds the translation). */
  private dialogHtml = '';
  private readonly powers: HTMLDivElement;
  private readonly shards: HTMLDivElement;
  private readonly numbers: DamageNumber[] = [];
  private readonly numberLayer: HTMLDivElement;
  private bannerT = 0;
  private hitT = 0;
  private ghost = 100;
  private fpsAcc = 0;
  private fpsFrames = 0;
  showDamageNumbers = true;
  showFps = false;

  private readonly weatherChip: HTMLDivElement;
  private readonly comboEl: HTMLDivElement;
  private readonly omenChip: HTMLDivElement;
  private readonly warBar: HTMLDivElement;
  /** Field battles (W5): both armies' morale. */
  private readonly battleBar: HTMLDivElement;
  private battleKey = '';
  private readonly huntBar: HTMLDivElement;
  private huntKey = '';
  readonly streamWidget: HTMLDivElement;
  private warKey = '';
  private readonly levelFill: HTMLDivElement;
  private readonly levelText: HTMLSpanElement;
  private levelKey = '';
  private comboT = 0;
  constructor(parent: HTMLElement) {
    this.root = h('div', { class: 'hud hidden' });
    this.quick = h('div', { class: 'quick' });
    this.dialogEl = h('div', { class: 'dialog hidden' });
    this.powers = h('div', { class: 'powers' });
    this.shards = h('div', { class: 'shard-count' });
    // Top-left: health / stamina / ink.
    this.healthGhost = h('div', { class: 'bar-ghost' });
    this.health = h('div', { class: 'bar-fill' });
    this.stamina = h('div', { class: 'bar-fill stamina' });
    this.staminaWrap = h('div', { class: 'bar thin' }, this.stamina);
    this.inkBar = h('div', { class: 'bar-fill ink' });
    this.breath = h('div', { class: 'bar-fill breath' });
    this.breathWrap = h('div', { class: 'bar thin faded' }, this.breath);
    this.levelFill = h('div', { class: 'lvl-fill' });
    this.levelText = h('span', { class: 'lvl-text' });
    this.root.append(h('div', { class: 'hud-tl' },
      h('div', { class: 'bar health' }, this.healthGhost, this.health),
      this.staminaWrap,
      h('div', { class: 'bar thin inkwrap' }, this.inkBar),
      this.breathWrap,
      this.shards,
      h('div', { class: 'lvl' }, this.levelText, h('div', { class: 'lvl-bar' }, this.levelFill)),
    ));
    // Top-right: kills + team meter.
    this.kills = h('div', { class: 'kills', text: 'YAKSHAS BANISHED 0' });
    this.teamFill = h('div', { class: 'team-fill' });
    this.team = h('div', { class: 'team' }, h('span', { class: 'team-dot' }), h('span', { class: 'team-icon' }), h('div', { class: 'team-bar' }, this.teamFill));
    this.objective = h('div', { class: 'objective' });
    this.levelStrip = h('div', { class: 'level-strip hidden' });
    this.netInfo = h('div', { class: 'netinfo' });
    this.root.append(h('div', { class: 'hud-tr' }, this.kills, this.team, this.levelStrip, this.objective, this.netInfo));
    // Boss bar.
    this.bossName = h('div', { class: 'boss-name' });
    this.bossFill = h('div', { class: 'boss-fill' });
    this.bossWrap = h('div', { class: 'boss hidden' }, this.bossName, h('div', { class: 'boss-bar' }, this.bossFill));
    this.root.append(this.bossWrap);
    // Reticle.
    this.reticleRing = h('div', { class: 'ret-ring' });
    this.hitmarker = h('div', { class: 'hitmarker' });
    this.reticle = h('div', { class: 'reticle' }, this.reticleRing, h('div', { class: 'ret-dot' }), this.hitmarker);
    this.root.append(this.reticle);
    // Ink slots.
    const slotRow = h('div', { class: 'slots' });
    INKS.forEach((ink, i) => {
      const el = h('div', { class: 'slot', style: `--ink-hud:${ink.hud}` },
        h('span', { class: 'slot-key', text: String(i + 1) }),
        h('span', { class: 'slot-name', text: tr(ink.name) }),
        h('span', { class: 'slot-cost', text: ink.cost ? String(ink.cost) : '∞' }));
      this.slots.push(el);
      slotRow.append(el);
    });
    this.prompt = h('div', { class: 'prompt hidden' });
    this.root.append(h('div', { class: 'hud-bc' }, this.prompt, this.weaponBar, h('div', { class: 'hud-row' }, this.quick, slotRow, this.powers)));
    // Centre banner.
    this.banner = h('div', { class: 'banner-text' });
    this.bannerSub = h('div', { class: 'banner-sub' });
    this.root.append(h('div', { class: 'banner hidden' }, this.banner, this.bannerSub));
    this.toasts = h('div', { class: 'toasts' });
    this.party = h('div', { class: 'party' });
    this.feed = h('div', { class: 'feed' });
    this.downed = h('div', { class: 'downed hidden' });
    this.fps = h('div', { class: 'fps hidden' });
    this.speedo = h('div', { class: 'speedo hidden' });
    this.windEl = h('div', { class: 'wind-gauge hidden' });
    this.numberLayer = h('div', { class: 'numbers' });
    this.labels = h('div', { class: 'labels' });
    this.minimap = new Minimap(this.root);
    this.weatherChip = h('div', { class: 'weather-chip hidden' });
    this.comboEl = h('div', { class: 'combo hidden' });
    this.omenChip = h('div', { class: 'omen-chip hidden' });
    this.warBar = h('div', { class: 'warbar hidden' });
    this.battleBar = h('div', { class: 'battlebar hidden' });
    this.huntBar = h('div', { class: 'huntbar hidden' });
    this.streamWidget = h('div', { class: 'stream-widget hidden' });
    this.root.append(this.streamWidget);
    this.root.append(this.weatherChip, this.comboEl, this.omenChip, this.warBar, this.huntBar, this.battleBar);
    this.compass = new Compass(this.root);
    this.root.append(this.dialogEl, this.speedo, this.windEl, this.toasts, this.party, this.feed, this.downed, this.fps, this.numberLayer, this.labels);
    parent.append(this.root);
  }

  /** Hide the HUD under a story cutscene's letterbox. */
  cinematic(on: boolean): void {
    this.root.classList.toggle('cine-hide', on);
  }

  show(on: boolean): void {
    this.root.classList.toggle('hidden', !on);
  }

  setVitals(health: number, stamina: number, ink: number, inkId: InkId, dt: number): void {
    this.health.style.width = `${health}%`;
    this.health.classList.toggle('low', health < 30);
    this.ghost = this.ghost > health ? Math.max(health, this.ghost - dt * 30) : health;
    this.healthGhost.style.width = `${this.ghost}%`;
    this.stamina.style.width = `${stamina}%`;
    this.staminaWrap.classList.toggle('faded', stamina >= 99.5);
    this.inkBar.style.width = `${ink}%`;
    this.inkBar.style.background = INKS[inkId].hud;
    this.slots.forEach((s, i) => {
      s.classList.toggle('active', i === inkId);
      s.classList.toggle('empty', ink < INKS[i].cost);
    });
  }

  /** Breath while diving (I14): shown under the water and while it refills, red when it runs low. */
  setBreath(pct: number, under: boolean): void {
    this.breath.style.width = `${pct}%`;
    this.breath.classList.toggle('low', pct < 25);
    this.breathWrap.classList.toggle('faded', !under && pct >= 99.5);
  }

  setKills(n: number, label: string): void {
    const t = tr(`${label} BANISHED ${n}`);
    if (this.kills.textContent !== t) {
      this.kills.textContent = t;
      this.kills.classList.remove('pop');
      void this.kills.offsetWidth;
      this.kills.classList.add('pop');
    }
  }

  setTeam(captured: number, total: number): void {
    this.teamFill.style.width = `${total > 0 ? (captured / total) * 100 : 0}%`;
  }

  setObjective(text: string): void {
    text = tr(text);
    if (this.objective.textContent !== text) this.objective.textContent = text;
  }

  /** The level strip (H9); null hides it. */
  setLevelStrip(l: { label: string; done: number; total: number; clock: string; over: boolean; pct?: number } | null): void {
    const key = l ? `${l.label}|${l.done}|${l.clock}|${l.over}|${l.pct}` : '';
    if (key === this.stripKey) return;
    this.stripKey = key;
    this.levelStrip.classList.toggle('hidden', !l);
    if (!l) return;
    this.levelStrip.replaceChildren(
      h('b', { text: l.label }),
      h('span', { class: 'ls-dots' }, ...Array.from({ length: l.total }, (_, i) => h('i', { class: i < l.done ? 'on' : i === l.done ? 'now' : '' }))),
      h('span', { class: `ls-clock${l.over ? ' over' : ''}`, text: l.clock }),
      // How far through the mission: the next one unlocks at 100%.
      h('span', { class: 'ls-bar', title: tr('Mission progress') }, h('i', { style: `width:${l.pct ?? 0}%` })),
      h('b', { class: 'ls-pct', text: `${l.pct ?? 0}%` }));
  }

  setNetInfo(text: string): void {
    if (this.netInfo.textContent !== text) this.netInfo.textContent = text;
  }

  setReticle(visible: boolean, draw: number, perfect: boolean): void {
    this.reticle.classList.toggle('visible', visible);
    const s = 1.9 - draw * 1.0;
    this.reticleRing.style.transform = `translate(-50%, -50%) scale(${s})`;
    this.reticle.classList.toggle('perfect', perfect);
  }

  hitMarker(head: boolean, kill = false): void {
    this.hitT = kill ? 0.35 : 0.18;
    this.hitmarker.classList.toggle('head', head);
    this.hitmarker.classList.toggle('kill', kill);
    this.hitmarker.classList.add('on');
  }

  showBanner(text: string, sub = '', seconds = 2.6): void {
    this.banner.textContent = tr(text);
    this.bannerSub.textContent = tr(sub);
    this.banner.parentElement!.classList.remove('hidden');
    this.banner.parentElement!.classList.remove('anim');
    void this.banner.offsetWidth;
    this.banner.parentElement!.classList.add('anim');
    this.bannerT = seconds;
  }

  private promptRaw = '';

  setPrompt(text: string | null): void {
    this.prompt.classList.toggle('hidden', !text);
    if (text && this.promptRaw !== text) {
      this.promptRaw = text;
      this.prompt.innerHTML = text;
      translateTree(this.prompt);
    }
  }

  private readonly bubbles: { el: HTMLDivElement; pos: THREE.Vector3; life: number }[] = [];

  /** A speech bubble over a speaker's head (barks, README §21.3). */
  bark(pos: THREE.Vector3, text: string, enemy: boolean): void {
    const el = h('div', { class: `bark${enemy ? ' enemy' : ''}`, text: tr(text) }) as HTMLDivElement;
    this.numberLayer.append(el);
    this.bubbles.push({ el, pos: pos.clone(), life: 2.6 });
    while (this.bubbles.length > 6) this.bubbles.shift()!.el.remove();
  }

  private readonly alertEls = new Map<number, { el: HTMLDivElement; fill: HTMLElement; mark: HTMLElement }>();
  private stealthTag: HTMLDivElement | null = null;

  /** Stealth awareness over sentries' heads: a filling “?” that turns into a red “!” (README §8.6). */
  alerts(list: { id: number; pos: THREE.Vector3; level: number; spotted: boolean }[], camera: THREE.Camera, width: number, height: number): void {
    const seen = new Set<number>();
    for (const a of list) {
      seen.add(a.id);
      let item = this.alertEls.get(a.id);
      if (!item) {
        const fill = h('span', { class: 'alert-fill' });
        const mark = h('b', { text: '?' });
        const el = h('div', { class: 'alert-icon' }, fill, mark) as HTMLDivElement;
        this.numberLayer.append(el);
        item = { el, fill, mark };
        this.alertEls.set(a.id, item);
      }
      const p = a.pos.clone().project(camera);
      const off = p.z > 1 || Math.abs(p.x) > 1.05 || Math.abs(p.y) > 1.05;
      item.el.style.display = off ? 'none' : 'block';
      if (off) continue;
      item.el.classList.toggle('spotted', a.spotted);
      item.mark.textContent = a.spotted ? '!' : '?';
      item.fill.style.height = `${Math.round(Math.min(1, a.level) * 100)}%`;
      item.el.style.transform = `translate(-50%, -100%) translate(${(p.x * 0.5 + 0.5) * width}px, ${(-p.y * 0.5 + 0.5) * height}px)`;
    }
    for (const [id, item] of this.alertEls) {
      if (seen.has(id)) continue;
      item.el.remove();
      this.alertEls.delete(id);
    }
  }

  private wantedEl: HTMLDivElement | null = null;
  private wantedKey = '';

  /** City notoriety under the minimap (README §8.6); level -1 hides it. */
  setWanted(level: number, fill: number): void {
    if (!this.wantedEl) {
      this.wantedEl = h('div', { class: 'wanted hidden' }) as HTMLDivElement;
      this.root.append(this.wantedEl);
    }
    const key = `${level}|${Math.round(fill * 20)}`;
    if (key === this.wantedKey) return;
    this.wantedKey = key;
    this.wantedEl.classList.toggle('hidden', level < 0 || fill <= 0);
    if (level < 0) return;
    const label = level === 2 ? tr('WANTED') : level === 1 ? tr('NOTICED') : tr('KNOWN');
    this.wantedEl.innerHTML = `<span class="wanted-label">${label}</span><span class="wanted-bar"><i style="width:${Math.round(fill * 100)}%"></i></span>`;
    this.wantedEl.dataset.level = String(level);
  }

  /** “Hidden” / “Blending in” tag above the vitals (null hides it). */
  setStealth(state: string | null): void {
    if (!this.stealthTag) {
      this.stealthTag = h('div', { class: 'stealth-tag hidden' }) as HTMLDivElement;
      this.root.append(this.stealthTag);
    }
    const text = state ? tr(state) : '';
    if (this.stealthTag.textContent !== text) this.stealthTag.textContent = text;
    this.stealthTag.classList.toggle('hidden', !state);
  }

  /** Weapon bar: owned weapons, the equipped one highlighted (README §7.4). */
  setWeapons(list: WeaponId[], active: WeaponId, key: string, ranged?: { icon: string; name: string }): void {
    const sig = `${list.join(',')}|${active}|${key}|${ranged?.name ?? ''}`;
    if (sig === this.weaponKey) return;
    this.weaponKey = sig;
    this.weaponBar.innerHTML = '';
    // A gun's rounds matter even when it is the only weapon you have.
    this.weaponBar.classList.toggle('hidden', list.length < 2 && !ranged);
    for (const id of list) {
      // The bow's place shows whatever you shoot with (W3): a gun, its rounds, or that it is being reloaded.
      const w = id === 'bow' && ranged ? { ...WEAPONS[id], icon: ranged.icon, name: ranged.name } : WEAPONS[id];
      this.weaponBar.append(h('div', { class: `weapon${id === active ? ' on' : ''}`, title: tr(w.name) }, h('span', { class: 'weapon-icon', text: w.icon }), h('span', { class: 'weapon-name', text: tr(w.name) })));
    }
    this.weaponBar.append(h('span', { class: 'weapon-key', text: key }));
  }

  /** Achievement unlocked card (README §16.3). */
  achievement(icon: string, name: string, text: string): void {
    const el = h('div', { class: 'ach-pop' }, h('span', { class: 'ach-icon', text: icon }), h('div', {}, h('small', { text: tr('Achievement unlocked') }), h('b', { text: tr(name) }), h('div', { text: tr(text) })));
    this.root.append(el);
    window.setTimeout(() => el.remove(), 4500);
  }

  /** Ink reaction name popping off a Yaksha (README §7.5). */
  reactionText(pos: THREE.Vector3, text: string, color: string): void {
    const el = h('div', { class: 'dmg react', text }) as HTMLDivElement;
    el.style.color = color;
    this.numberLayer.append(el);
    this.numbers.push({ el, pos: pos.clone(), life: 1.3 });
  }

  /** Hero level and XP toward the next one. */
  setLevel(level: number, frac: number): void {
    const key = `${level}:${Math.round(frac * 100)}`;
    if (key === this.levelKey) return;
    this.levelKey = key;
    this.levelText.textContent = `LV ${level}`;
    this.levelFill.style.width = `${Math.round(frac * 100)}%`;
  }

  /** Ink combo meter: count of chained reactions. */
  setCombo(count: number, name: string, color: string): void {
    this.comboT = 4;
    this.comboEl.classList.remove('hidden', 'pop');
    void this.comboEl.offsetWidth;
    this.comboEl.classList.add('pop');
    this.comboEl.innerHTML = `<b>INK COMBO ×${count}</b><span style="color:${color}">${name}</span>`;
  }

  /** Banner War scoreboard: team scores, site owners and the clock. */
  /** Field battles (W5): your army and his host, each with its morale, how many still stand, and what he is doing. */
  setBattle(b: {
    you: { name: string; morale: number; able: number; total: number };
    foe: { name: string; morale: number; able: number; total: number; commander: number };
    order: string; phase: string; deployIn: number;
  } | null): void {
    this.battleBar.classList.toggle('hidden', !b);
    if (!b) {
      this.battleKey = '';
      return;
    }
    const what = b.phase === 'deploy' ? `${tr('Form up, they are watching you')} · ${Math.ceil(b.deployIn)}`
      : b.order === 'volley' ? tr('They loose!') : b.order === 'advance' ? tr('They advance!') : b.order === 'all-in' ? tr('He rides in himself!') : '';
    const key = `${b.you.morale}|${b.you.able}|${b.foe.morale}|${b.foe.able}|${what}`;
    if (key === this.battleKey) return;
    this.battleKey = key;
    const side = (cls: string, name: string, m: number, able: number, total: number): string =>
      `<div class="bb-side ${cls}"><b>${name}</b><span class="bb-bar"><i style="width:${Math.max(0, Math.min(100, m))}%"></i></span><small>${tr('Morale')} ${m} · ${able}/${total}</small></div>`;
    this.battleBar.innerHTML = side('you', b.you.name, b.you.morale, b.you.able, b.you.total) + `<span class="bb-vs">⚔</span>` + side('foe', b.foe.name, b.foe.morale, b.foe.able, b.foe.total) + (what ? `<div class="bb-order">${what}</div>` : '');
  }

  setWar(w: { score: [number, number]; owners: number[]; progress: number[]; time: number; myTeam: number } | null): void {
    this.warBar.classList.toggle('hidden', !w);
    if (!w) return;
    const m = Math.floor(w.time / 60), s = Math.floor(w.time % 60);
    const key = `${Math.floor(w.score[0])}|${Math.floor(w.score[1])}|${w.owners.join()}|${w.progress.map((p) => Math.round(p * 10)).join()}|${m}:${s}|${w.myTeam}`;
    if (key === this.warKey) return;
    this.warKey = key;
    const site = (o: number, p: number, i: number): string => `<span class="war-site o${o}" style="--p:${Math.round(Math.abs(p) * 100)}%;--c:${p >= 0 ? '#1e3bd6' : '#b5121b'}">${'ABC'[i] ?? i + 1}</span>`;
    this.warBar.innerHTML = `<b class="t0${w.myTeam === 0 ? ' me' : ''}">BLUE ${Math.floor(w.score[0])}</b>${w.owners.map((o, i) => site(o, w.progress[i], i)).join('')}<b class="t1${w.myTeam === 1 ? ' me' : ''}">${Math.floor(w.score[1])} CRIMSON</b><span class="war-time">${m}:${String(s).padStart(2, '0')}</span>`;
  }

  /**
   * Wanted: your target's proximity compass (band, and a bearing once close),
   * how near your own hunter is, your score and the clock.
   */
  setHunt(w: { target: string | null; band: string; bearing: number | null; hunted: string; score: number; rank: string; time: number } | null): void {
    this.huntBar.classList.toggle('hidden', !w);
    if (!w) return;
    const m = Math.floor(w.time / 60), s = Math.floor(w.time % 60);
    const bearing = w.bearing === null ? null : Math.round(w.bearing / 15) * 15;
    const key = `${w.target}|${w.band}|${bearing}|${w.hunted}|${w.score}|${w.rank}|${m}:${s}`;
    if (key === this.huntKey) return;
    this.huntKey = key;
    const arrow = bearing === null ? '' : `<span class="hunt-arrow" style="transform:rotate(${bearing}deg)">▲</span>`;
    const target = w.target ? `<span class="hunt-target band-${w.band}">◎ ${tr('Target')}: <b>${w.target}</b> · ${tr(w.band === 'here' ? 'Close enough to touch' : w.band === 'close' ? 'Close by' : w.band === 'near' ? 'Nearby' : 'Far away')}${arrow}</span>` : `<span class="hunt-target">${tr('Waiting for a contract…')}</span>`;
    const hunted = w.hunted === 'far' || !w.hunted ? '' : `<span class="hunt-hunted band-${w.hunted}">⚠ ${tr(w.hunted === 'here' ? 'Your hunter is upon you' : 'Your hunter is close')}</span>`;
    this.huntBar.innerHTML = `${target}${hunted}<span class="hunt-score">${w.score} · ${w.rank}</span><span class="war-time">${m}:${String(s).padStart(2, '0')}</span>`;
  }

  /** Endless Siege curses in play and the score multiplier. */
  setOmens(text: string | null, tip = ''): void {
    this.omenChip.classList.toggle('hidden', !text);
    if (text && this.omenChip.textContent !== text) {
      this.omenChip.textContent = text;
      this.omenChip.title = tip;
    }
  }

  /** Small weather chip under the minimap. */
  setWeather(icon: string | null, name = '', tip = ''): void {
    this.weatherChip.classList.toggle('hidden', icon === null);
    const text = `${icon ?? ''} ${tr(name)}`;
    if (this.weatherChip.textContent !== text) {
      this.weatherChip.textContent = text;
      this.weatherChip.title = tr(tip);
    }
  }

  toast(text: string): void {
    const el = h('div', { class: 'toast', text: tr(text) });
    this.toasts.append(el);
    while (this.toasts.children.length > 4) this.toasts.firstChild?.remove();
    window.setTimeout(() => el.classList.add('out'), 2600);
    window.setTimeout(() => el.remove(), 3200);
  }

  feedLine(text: string): void {
    const el = h('div', { class: 'feed-line', text });
    this.feed.prepend(el);
    while (this.feed.children.length > 5) this.feed.lastChild?.remove();
    window.setTimeout(() => el.remove(), 6000);
  }

  setBoss(name: string | null, hp01: number): void {
    this.bossWrap.classList.toggle('hidden', !name);
    if (name) {
      this.bossName.textContent = name;
      this.bossFill.style.width = `${hp01 * 100}%`;
    }
  }

  setParty(list: PartyEntry[]): void {
    const html = list.map((p) =>
      `<div class="pm${p.downed ? ' down' : ''}"><span>${escapeHtml(p.name)}</span><i style="width:${Math.max(0, p.health)}%"></i></div>`).join('');
    if (this.party.innerHTML !== html) this.party.innerHTML = html;
  }

  /** NPC dialogue box. */
  private tutorialEl: HTMLDivElement | null = null;

  private saveEl: HTMLDivElement | null = null;
  private saveTimer = 0;

  /** Brief "saved" quill in the corner. */
  saving(): void {
    if (!this.saveEl) {
      this.saveEl = h('div', { class: 'save-ind', text: `✎ ${tr('Saved')}` });
      this.root.append(this.saveEl);
    }
    this.saveEl.classList.add('on');
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => this.saveEl?.classList.remove('on'), 1600);
  }

  private captionEl: HTMLDivElement | null = null;
  private readonly captionSeen = new Map<string, number>();

  /** Sound caption (accessibility); repeated captions are throttled. */
  caption(text: string): void {
    const now = performance.now();
    if ((this.captionSeen.get(text) ?? 0) > now - 1500) return;
    this.captionSeen.set(text, now);
    if (!this.captionEl) {
      this.captionEl = h('div', { class: 'captions' });
      this.root.append(this.captionEl);
    }
    const line = h('div', { class: 'caption-line', text });
    this.captionEl.append(line);
    while (this.captionEl.children.length > 3) this.captionEl.firstChild?.remove();
    window.setTimeout(() => line.remove(), 2600);
  }

  /** Tutorial goal card (left side). */
  /** The training panel: its step, how far through (the first level opens at 100%), and how to skip (null: it cannot be skipped). */
  setTutorial(html: string | null, step: number, total: number, skipKey: string | null = 'Esc'): void {
    if (!this.tutorialEl) {
      this.tutorialEl = h('div', { class: 'tutorial hidden' });
      this.root.append(this.tutorialEl);
    }
    this.tutorialEl.classList.toggle('hidden', !html);
    if (!html) return;
    const pct = total ? Math.round(((html.includes('tut-ok') ? step : step - 1) / total) * 100) : 0;
    const skip = skipKey ? ` · ${skipKey} → ${tr('Skip tutorial')}` : ` · ${tr('Finish training to open Level 1')}`;
    this.tutorialEl.innerHTML = `<div class="tut-step">${tr('Training')} ${step} / ${total} · ${pct}%${skip}</div><div class="tut-bar"><i style="width:${pct}%"></i></div>${html}`;
  }

  private hintEl: HTMLDivElement | null = null;
  private hintT = 0;

  /** A one-time field-guide card (README §8.6); hides itself after a few seconds. */
  hint(title: string, html: string): void {
    if (!this.hintEl) {
      this.hintEl = h('div', { class: 'tutorial hint hidden' }) as HTMLDivElement;
      this.root.append(this.hintEl);
    }
    this.hintEl.innerHTML = `<div class="tut-step">Field guide</div><div class="tut-title">${title}</div><div>${html}</div>`;
    translateTree(this.hintEl);
    this.hintEl.classList.remove('hidden');
    this.hintT = 8.5;
  }

  setDialog(html: string | null): void {
    this.dialogEl.classList.toggle('hidden', !html);
    if (html && this.dialogHtml !== html) {
      this.dialogHtml = html;
      this.dialogEl.innerHTML = html;
      translateTree(this.dialogEl);
    }
    if (!html) this.dialogHtml = '';
  }

  /** Power slots with radial cooldowns (README §17.1). */
  setPowers(list: { icon: string; name: string; cd: number; ready: boolean; ult: boolean }[], keys: string[]): void {
    const html = list.map((p, i) => {
      const deg = Math.round(p.cd * 360);
      return `<div class="power${p.ready ? ' ready' : ''}${p.ult ? ' ult' : ''}" title="${p.name}" style="--cd:${deg}deg"><span class="pi">${p.icon}</span><b>${keys[i] ?? ''}</b></div>`;
    }).join('');
    if (this.powers.innerHTML !== html) this.powers.innerHTML = html;
  }

  /** Consumable quick-bar (keys 5–7) and Ink Shard balance. */
  setInventory(shards: number, herb: number, vial: number, tea: number, keys: string[] = ['5', '6', '7']): void {
    const html = `<span class="${herb ? '' : 'none'}"><b>${keys[0]}</b>🌿${herb}</span><span class="${vial ? '' : 'none'}"><b>${keys[1]}</b>🧪${vial}</span><span class="${tea ? '' : 'none'}"><b>${keys[2]}</b>🍵${tea}</span>`;
    if (this.quick.innerHTML !== html) this.quick.innerHTML = html;
    const t = `◆ ${shards}`;
    if (this.shards.textContent !== t) this.shards.textContent = t;
  }

  /** Show the wind against your aim: `angle` relative to the view (0 = blowing away from you, + to the left, as the compass arrows), null to hide. */
  setWind(angle: number | null, strength: number): void {
    this.windEl.classList.toggle('hidden', angle === null);
    if (angle === null) return;
    const deg = -Math.round((angle * 180) / Math.PI / 5) * 5;
    const html = `<i style="transform:rotate(${deg}deg)">↑</i><b>${strength.toFixed(1)}</b>`;
    if (this.windEl.innerHTML !== html) this.windEl.innerHTML = html;
    this.windEl.classList.toggle('strong', strength >= 3.5);
  }

  setSpeed(kmh: number | null, drifting: boolean): void {
    this.speedo.classList.toggle('hidden', kmh === null);
    if (kmh !== null) {
      const html = `<b>${kmh}</b><span>KM/H</span>${drifting ? '<i>DRIFT!</i>' : ''}`;
      if (this.speedo.innerHTML !== html) this.speedo.innerHTML = html;
    }
  }

  setDowned(text: string | null): void {
    this.downed.classList.toggle('hidden', !text);
    if (text) this.downed.textContent = tr(text);
  }

  private readonly spareNumbers: HTMLDivElement[] = [];
  private readonly _num = new THREE.Vector3();

  damageNumber(pos: THREE.Vector3, amount: number, head: boolean, color?: string, crit = false): void {
    if (!this.showDamageNumbers) return;
    // Number elements are reused (K5): a fight makes dozens a second.
    const el = this.spareNumbers.pop() ?? (h('div', {}) as HTMLDivElement);
    el.className = `dmg${head ? ' head' : ''}${crit ? ' crit' : ''}`;
    el.textContent = crit ? `${amount}!` : String(amount);
    el.style.color = color ?? '';
    el.style.opacity = '0';
    this.numberLayer.append(el);
    this.numbers.push({ el, pos: pos.clone(), life: 0.9 });
  }

  update(dt: number, camera: THREE.Camera, width: number, height: number): void {
    if (this.comboT > 0) {
      this.comboT -= dt;
      if (this.comboT <= 0) this.comboEl.classList.add('hidden');
    }
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) this.banner.parentElement!.classList.add('hidden');
    }
    if (this.hitT > 0) {
      this.hitT -= dt;
      if (this.hitT <= 0) this.hitmarker.classList.remove('on');
    }
    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const n = this.numbers[i];
      n.life -= dt;
      n.pos.y += dt * 1.2;
      const p = this._num.copy(n.pos).project(camera);
      if (n.life <= 0 || p.z > 1) {
        n.el.remove();
        if (this.spareNumbers.length < 64) this.spareNumbers.push(n.el);
        this.numbers.splice(i, 1);
        continue;
      }
      n.el.style.transform = `translate(-50%, -50%) translate(${(p.x * 0.5 + 0.5) * width}px, ${(-p.y * 0.5 + 0.5) * height}px) scale(${0.8 + n.life * 0.4})`;
      n.el.style.opacity = String(Math.min(1, n.life * 3));
    }
    if (this.hintT > 0) {
      this.hintT -= dt;
      if (this.hintT <= 0) this.hintEl?.classList.add('hidden');
    }
    for (let i = this.bubbles.length - 1; i >= 0; i--) {
      const b = this.bubbles[i];
      b.life -= dt;
      const p = b.pos.clone().project(camera);
      if (b.life <= 0) {
        b.el.remove();
        this.bubbles.splice(i, 1);
        continue;
      }
      const off = p.z > 1 || Math.abs(p.x) > 1.1 || Math.abs(p.y) > 1.1;
      b.el.style.display = off ? 'none' : 'block';
      b.el.style.transform = `translate(-50%, -100%) translate(${(p.x * 0.5 + 0.5) * width}px, ${(-p.y * 0.5 + 0.5) * height}px)`;
      b.el.style.opacity = String(Math.min(1, b.life * 2));
    }
    this.fps.classList.toggle('hidden', !this.showFps);
    if (this.showFps) {
      this.fpsAcc += dt;
      this.fpsFrames++;
      if (this.fpsAcc > 0.5) {
        this.fps.textContent = `${Math.round(this.fpsFrames / this.fpsAcc)} FPS`;
        this.fpsAcc = 0;
        this.fpsFrames = 0;
      }
    }
  }
}

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}
