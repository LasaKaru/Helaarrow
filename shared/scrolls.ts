/**
 * Challenge scrolls (F22): short arena levels, each with its own wave set
 * and a twist, rated one to three stars. One star for finishing, two for
 * beating the par time, three for a fast, clean run.
 */
import { EnemyKind } from './rules';
import { ZoneId } from './terrain';

export type ScrollRule = 'standard' | 'masked' | 'grounded' | 'untouched';

export interface ScrollLevel {
  id: string;
  zone: ZoneId;
  name: string;
  at: [number, number];
  rule: ScrollRule;
  /** Waves, each a list of enemy kinds. */
  waves: EnemyKind[][];
  /** Seconds for two stars and for three. */
  par: [number, number];
  /** Health you may lose and still earn three stars. */
  clean: number;
}

const G = EnemyKind.Grunt, B = EnemyKind.Brute, T = EnemyKind.Thrower;

export const SCROLLS: ScrollLevel[] = [
  { id: 'sc-petals', zone: ZoneId.Yamato, name: 'Falling Petals', at: [40, -360], rule: 'standard', waves: [[G, G, G], [G, G, T, T], [B, G, G]], par: [90, 55], clean: 40 },
  { id: 'sc-ronin', zone: ZoneId.Yamato, name: 'Forty-Seven Ronin', at: [-120, 240], rule: 'grounded', waves: [[G, G, G, G], [T, T, G, G], [B, B]], par: [110, 70], clean: 40 },
  { id: 'sc-dokkaebi', zone: ZoneId.Joseon, name: 'Night of the Dokkaebi', at: [40, 320], rule: 'masked', waves: [[G, G, G], [G, T, T], [B, G, T]], par: [110, 70], clean: 40 },
  { id: 'sc-tiger', zone: ZoneId.Joseon, name: 'The Tiger Hunt', at: [120, -280], rule: 'untouched', waves: [[G, G], [B], [B, T]], par: [90, 60], clean: 25 },
  { id: 'sc-tank', zone: ZoneId.Anuradhapura, name: 'Guardians of the Tank', at: [-360, 120], rule: 'standard', waves: [[G, G, G, T], [B, G, G], [B, B, T]], par: [120, 80], clean: 40 },
  { id: 'sc-sanni', zone: ZoneId.Anuradhapura, name: 'Dance of the Eighteen Sanni', at: [-320, -80], rule: 'masked', waves: [[G, G, G, G], [T, T, T], [B, B, G]], par: [130, 85], clean: 40 },
  { id: 'sc-pass', zone: ZoneId.Himalaya, name: 'Hold the High Pass', at: [-360, 160], rule: 'grounded', waves: [[G, G, G], [T, T, G, G], [B, B, T]], par: [120, 80], clean: 40 },
  { id: 'sc-yeti', zone: ZoneId.Himalaya, name: 'Footprints in the Snow', at: [-400, -120], rule: 'untouched', waves: [[G, G, G], [B, G], [B, B]], par: [100, 65], clean: 25 },
];

export const RULE_TEXT: Record<ScrollRule, string> = {
  standard: 'Banish every wave',
  masked: 'Every Yaksha wears a Sanni mask',
  grounded: 'No crow form — taking wing voids the run',
  untouched: 'Lose more than half your health and the run is void',
};

/** Stars for a finished run. */
export function scrollStars(lv: ScrollLevel, seconds: number, lost: number): 1 | 2 | 3 {
  if (seconds <= lv.par[1] && lost <= lv.clean) return 3;
  return seconds <= lv.par[0] ? 2 : 1;
}

/** Rewards at total-star milestones. */
export const STAR_REWARDS: [number, string][] = [[8, 'charm-feather'], [16, 'charm-elephant'], [24, 'charm-sun']];

/** Arena radius: leaving it ends the run. */
export const SCROLL_RADIUS = 20;
