import { h } from './dom';
import { studioMark } from './brand';
import type { ZoneDef } from '../../shared/zones';

const TIPS = [
  'Press N to switch weapons. Tap attack for a combo, hold and release for a heavy blow.',
  'The Gada’s heavy slam cracks Sanni masks outright.',
  'Throw the Chakram through a line of Yakshas — it flies back to your hand.',
  'Ink combos: soak a Yaksha with Azure, then hit it with Crimson for a Steam Burst that stuns the crowd.',
  'Dream seeds burn: Crimson on a seeded Yaksha starts a Wildfire that leaps to its friends.',
  'Bone cashes in any mark: Shatter a burning Yaksha, Pin a soaked one, burst a seed into thorns.',
  'In the rain every Yaksha is soaked, so Crimson arrows turn to steam.',
  'Run at a waist-high wall while sprinting to vault it; walk into anything up to head height to mantle onto it.',
  'Sprint and jump along a tall wall to wall-run, then press Jump to kick off it.',
  'Climbing stone drains stamina. Paint Dream vines on a wall and you can climb it for free.',
  'Press Crouch just before a long fall lands to roll out of it unhurt.',
  'Release the bow as the ring flashes white for a Perfect Shot.',
  'Crimson ink explodes on impact. Azure ink tethers and drags. Dream ink grows healing flowers.',
  'Hold jump in the air to glide on your cape.',
  'Red ground means danger: step out before the strike lands.',
  'Jump over a Warden’s shockwave ring.',
  'The Ash Gladiator is open to punishment after a spear charge.',
  'Hold B (or LB + D-pad down) for emotes, and mark spots for your party.',
  'Reclaimed banners become merchants. Press E there to trade.',
  'Villagers with a golden ! have missions for you.',
  'Press M for the map and click to set a waypoint.',
  'Become the crow (Q) to cross the zone quickly and scout ahead.',
  'Drive into Yakshas: ramming at speed hurts them.',
  'Banishing Yakshas charges the Thunder Sigil (G).',
  'Ayubowan! It means “may you live long”.',
  'Progress saves automatically when you reclaim a banner or finish a mission.',
  'Crouch while loosing an Azure arrow to paint a walkable bridge; with Dream ink, grow a vine to climb.',
  'Hold H (or middle mouse) and paint a sigil to cast any power.',
];

/**
 * Ink-brush loading screen shown while a zone is built in stages:
 * zone title, a brush-stroke progress bar, the current step and a tip.
 */
export class LoadingScreen {
  private readonly root: HTMLDivElement;
  private readonly title: HTMLHeadingElement;
  private readonly sub: HTMLParagraphElement;
  private readonly stroke: SVGPathElement;
  private readonly step: HTMLDivElement;
  private readonly tip: HTMLParagraphElement;

  constructor(parent: HTMLElement) {
    this.title = h('h1', { class: 'logo' });
    this.sub = h('p', { class: 'load-sub' });
    this.step = h('div', { class: 'load-step' });
    this.tip = h('p', { class: 'load-tip' });
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 600 40');
    svg.setAttribute('class', 'load-bar');
    const track = document.createElementNS(ns, 'path');
    const d = 'M8 22 C 120 10, 220 32, 320 20 S 520 12, 592 22';
    track.setAttribute('d', d);
    track.setAttribute('class', 'load-track');
    this.stroke = document.createElementNS(ns, 'path');
    this.stroke.setAttribute('d', d);
    this.stroke.setAttribute('class', 'load-stroke');
    this.stroke.setAttribute('pathLength', '100');
    svg.append(track, this.stroke);
    this.root = h('div', { class: 'loading hidden' },
      h('div', { class: 'load-inner' }, this.title, this.sub, svg as unknown as HTMLElement, this.step, this.tip,
        h('div', { class: 'load-enso' })), studioMark('load-mark'));
    parent.append(this.root);
  }

  show(zone: ZoneDef): void {
    this.title.textContent = zone.name.toUpperCase();
    this.sub.textContent = zone.subtitle;
    this.tip.textContent = `Tip: ${TIPS[Math.floor(Math.random() * TIPS.length)]}`;
    this.progress(0, 'Preparing paper');
    this.root.classList.remove('hidden', 'out');
  }

  progress(k: number, label: string): void {
    this.stroke.style.strokeDashoffset = String(100 - Math.max(0, Math.min(1, k)) * 100);
    this.step.textContent = label;
  }

  hide(): void {
    this.root.classList.add('out');
    window.setTimeout(() => this.root.classList.add('hidden'), 450);
  }
}
