/**
 * The rival archer (F31). Akane of the Red Quill was the Scribe's other
 * apprentice. She hunts you across every zone, ambushing you in the open,
 * and she remembers: each time you drive her off she comes back a rank
 * higher and adapted to how you beat her; each time she downs you she grows
 * prouder. At rank 5 the duel is to the end.
 */
import type { PlayerLook } from './protocol';

export const RIVAL = {
  name: 'Akane',
  title: 'the Vermilion Arrow',
  /** Ranks 1–5; the fifth is the final duel. */
  maxRank: 5,
  /** Minutes of open-world play before the first ambush, and between ambushes. */
  firstAfter: 6,
  every: [12, 18] as const,
  /** Hero level before she starts hunting you. */
  minLevel: 4,
  /** She falls back when brought this low (except in the final duel). */
  retreatAt: 0.15,
  /** Leaving her this far behind ends the ambush (she melts away). */
  leash: 90,
} as const;

export const RIVAL_LOOK: PlayerLook = {
  height: 1.0, build: 0.95, skin: '#f1d0b5', inkReactive: false,
  hair: '#111111', cape: '#b5121b', top: '#1a1a1a', skirt: '#b5121b', legs: '#1a1a1a', bow: '#b5121b',
  hairStyle: 'ponytail', outfit: 'pants', capeStyle: 'scarf', headgear: 'mask',
};

export type RivalTrait = 'warded' | 'wary' | 'proud';

export const RIVAL_TRAITS: Record<RivalTrait, { name: string; text: string }> = {
  warded: { name: 'Ink Ward', text: 'Takes 30% less damage from arrows' },
  wary: { name: 'Wary', text: 'Leaps clear when you close in' },
  proud: { name: 'Pride', text: '+15% health for every time she has downed you' },
};

export interface RivalState {
  rank: number;
  /** Times she has downed you, and times you drove her off. */
  wins: number;
  losses: number;
  traits: RivalTrait[];
  /** The final duel is won: she hunts no more. */
  done: boolean;
}

export function newRival(): RivalState {
  return { rank: 1, wins: 0, losses: 0, traits: [], done: false };
}

export function parseRival(raw: unknown): RivalState {
  const r = newRival();
  if (!raw || typeof raw !== 'object') return r;
  const o = raw as Record<string, unknown>;
  const int = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.floor(v))) : d);
  r.rank = int(o.rank, 1, RIVAL.maxRank, 1);
  r.wins = int(o.wins, 0, 999, 0);
  r.losses = int(o.losses, 0, 999, 0);
  r.done = o.done === true;
  if (Array.isArray(o.traits)) for (const t of o.traits) if ((t === 'warded' || t === 'wary' || t === 'proud') && !r.traits.includes(t)) r.traits.push(t);
  return r;
}

/** Her strength at a rank: health, arrow damage, and escorts drawn beside her. */
export function rivalStats(s: RivalState): { hp: number; damage: number; escorts: number; speed: number } {
  const k = s.rank - 1;
  return {
    hp: Math.round(520 * (1 + 0.35 * k) * (s.traits.includes('proud') ? 1 + 0.15 * Math.min(5, s.wins) : 1)),
    damage: 14 + 4 * k,
    escorts: s.rank >= 3 ? s.rank - 1 : 0,
    speed: 1.15 + 0.05 * k,
  };
}

/** You drove her off: she ranks up and adapts to how you won. */
export function rivalBeaten(s: RivalState, by: 'arrow' | 'blade'): RivalState {
  const out = { ...s, traits: [...s.traits], losses: s.losses + 1 };
  if (s.rank >= RIVAL.maxRank) {
    out.done = true;
    return out;
  }
  out.rank = s.rank + 1;
  const adapt: RivalTrait = by === 'arrow' ? 'warded' : 'wary';
  if (!out.traits.includes(adapt)) out.traits.push(adapt);
  return out;
}

/** She downed you: she grows prouder. */
export function rivalWon(s: RivalState): RivalState {
  const out = { ...s, traits: [...s.traits], wins: s.wins + 1 };
  if (!out.traits.includes('proud')) out.traits.push('proud');
  return out;
}

/** Her taunts, by moment. */
export const RIVAL_LINES = {
  ambush: [
    'Still drawing like a scribe’s apprentice? Let me show you how the Quill does it.',
    'The Scribe chose you. I have never forgiven either of you.',
    'Every zone you save, I will be waiting in.',
    'You learned. So did I.',
  ],
  retreat: [
    'This is not over. Next time I will be ready for that.',
    'Enjoy it. I will be back, and I will remember.',
    'Lucky. Luck runs out.',
  ],
  win: [
    'Down again. The Scribe should have chosen me.',
    'Get up. I want you to remember this.',
  ],
  final: 'The last page, then. Only one of us walks away with a bow.',
  done: 'Then… draw your own story. I am done with his.',
} as const;
