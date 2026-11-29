import type { PlayerLook, WornModel } from './protocol';

/**
 * Which rigged model a person of the world wears when they were given none (README §15, the style gap):
 * the model that best fits what the figure built in code would have worn. Decided from the look alone, so
 * everyone in a co-op game sees the same person in the same body.
 */
export function dressModel(look: PlayerLook): WornModel {
  if (look.model) return look.model;
  if (look.age === 'toddler') return 'baby';
  if (look.age === 'child') return 'boy';
  // The old (grey or white hair): the old villager, or the grandmother.
  if (GREY.has(look.hair.toLowerCase())) return elderModel(look);
  if (look.headgear === 'oni' || look.outfit === 'samurai') return 'samurai';
  if (look.outfit === 'robe') return saffron(look.top) ? 'monk' : 'elder';
  if (look.outfit === 'skirt' || look.outfit === 'drape' || ['long', 'twin', 'ponytail', 'bun', 'bob'].includes(look.hairStyle)) return 'woman';
  if (look.headgear === 'mask' || look.headgear === 'hood') return 'ronin';
  if (look.build >= 1.08 || (look.headgear === 'hat' && look.outfit === 'pants')) return 'guard';
  return 'fisherman';
}

/** The grey and white hair the old are given (shared/civilians.ts). */
const GREY = new Set(['#8a8a8a', '#d0d0d0', '#e8e8e8']);

/** An old person's model: the grandmother for a skirt or long hair, else the old villager. */
export function elderModel(look: PlayerLook): WornModel {
  return look.outfit === 'skirt' || look.outfit === 'drape' || ['long', 'bun', 'ponytail'].includes(look.hairStyle) ? 'grandma' : 'oldman';
}

/** A saffron or orange robe (the monks'). */
function saffron(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  if (max < 120 || max - min < 70 || max !== r) return false;
  const hue = ((g - b) / (max - min)) * 60;
  return hue >= 15 && hue <= 50;
}
