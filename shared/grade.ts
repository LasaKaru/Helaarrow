/**
 * Per-land colour grade and valley fog (P3).
 *
 * Every land gets its own look in the ink post pass: a lift (tint in the
 * shadows), a gain (tint in the lights), contrast and saturation. The
 * Himalaya reads cold and pale, the Silk Road hot and hard, Angkor humid and
 * teal, Ravana's Kingdom crimson and deep.
 *
 * Valley fog lies in the low ground: below a height worked out from the
 * terrain around the player (so it finds the valleys of any land), thickest
 * at dawn and dusk, thinned by dust storms. Pure data and helpers for tests.
 */
import { ZoneId } from './terrain';

export type RGB = [number, number, number];

export interface Grade {
  /** Added in the shadows (−0.1…0.1 per channel). */
  lift: RGB;
  /** Multiplied in the lights (around 1). */
  gain: RGB;
  contrast: number;
  saturation: number;
  /** Valley fog: how thick (0–1) and its colour (mixed with the land's fog colour). */
  valley: number;
  valleyTint: RGB;
}

const g = (lift: RGB, gain: RGB, contrast: number, saturation: number, valley: number, valleyTint: RGB): Grade => ({ lift, gain, contrast, saturation, valley, valleyTint });

export const GRADES: Record<ZoneId, Grade> = {
  // Red sun over ink grass: plum shadows, warm lights.
  [ZoneId.Meadows]: g([0.02, -0.005, 0.03], [1.04, 1.0, 0.95], 1.05, 1.04, 0.35, [0.95, 0.9, 0.88]),
  // Tea country: lush, warm, misty in the folds.
  [ZoneId.Lanka]: g([0.0, 0.01, 0.0], [1.03, 1.02, 0.95], 1.04, 1.1, 0.6, [0.9, 0.95, 0.92]),
  // Wonders: bright and clean, a touch of gold.
  [ZoneId.Wonders]: g([0.0, 0.0, 0.01], [1.03, 1.01, 0.97], 1.03, 1.02, 0.2, [0.95, 0.95, 0.95]),
  // Northern Highlands: cool and grey-green, peat mist.
  [ZoneId.Highlands]: g([-0.01, 0.0, 0.025], [0.97, 1.0, 1.03], 1.02, 0.88, 0.7, [0.86, 0.9, 0.94]),
  // Yamato: soft, pastel, blossom-pink lights.
  [ZoneId.Yamato]: g([0.01, 0.0, 0.02], [1.03, 0.99, 1.0], 0.98, 0.95, 0.6, [0.96, 0.92, 0.94]),
  // Joseon: crisp, teal shadows, autumn lights.
  [ZoneId.Joseon]: g([-0.01, 0.01, 0.02], [1.04, 1.0, 0.96], 1.05, 1.0, 0.6, [0.9, 0.93, 0.95]),
  // Anuradhapura: golden dust.
  [ZoneId.Anuradhapura]: g([0.02, 0.01, -0.01], [1.05, 1.01, 0.92], 1.04, 1.02, 0.3, [0.97, 0.93, 0.86]),
  // Silk Road: hot, hard light, bleached shadows.
  [ZoneId.SilkRoad]: g([0.03, 0.015, -0.01], [1.07, 1.0, 0.88], 1.1, 0.96, 0.1, [0.98, 0.9, 0.78]),
  // Angkor: a warm paper morning, the shade a neutral grey wash (the scroll coloured in, not a green filter).
  [ZoneId.Angkor]: g([0.004, 0.004, 0.0], [1.0, 1.0, 0.97], 1.03, 1.0, 0.45, [0.93, 0.94, 0.92]),
  // Himalaya: cold, thin air, pale.
  [ZoneId.Himalaya]: g([0.0, 0.01, 0.035], [0.96, 1.0, 1.06], 1.0, 0.85, 0.5, [0.9, 0.94, 1.0]),
  // The Margin: the paper itself, low colour, cream lights.
  [ZoneId.Margin]: g([0.02, 0.02, 0.015], [1.02, 1.01, 0.96], 0.95, 0.8, 0.4, [1.0, 0.98, 0.93]),
  // Bagan: hazy orange dawn over the plain of temples.
  [ZoneId.Bagan]: g([0.025, 0.01, 0.0], [1.06, 1.0, 0.9], 1.02, 1.0, 0.7, [1.0, 0.9, 0.8]),
  // Ravana's Kingdom: crimson lights, deep shadows.
  [ZoneId.Lankapura]: g([0.01, -0.01, 0.0], [1.08, 0.96, 0.92], 1.12, 1.05, 0.45, [0.9, 0.82, 0.82]),
  // Kandy: green hills in soft mist.
  [ZoneId.Kandy]: g([0.0, 0.01, 0.01], [1.0, 1.02, 0.98], 1.0, 1.02, 0.8, [0.9, 0.95, 0.94]),
  // The Southern Shore: bright tropic, cyan shade.
  [ZoneId.Yala]: g([-0.015, 0.01, 0.02], [1.04, 1.02, 0.97], 1.05, 1.12, 0.25, [0.92, 0.96, 0.98]),
  // The Middle Kingdom: jade-green karsts in river mist, a little warm red in the lights.
  [ZoneId.China]: g([-0.005, 0.01, 0.005], [1.03, 1.01, 0.97], 1.02, 1.04, 0.85, [0.9, 0.95, 0.93]),
  // The Birch Kingdom: cool northern light, white birch bark, a touch of gold on the domes.
  [ZoneId.Rus]: g([-0.01, 0.0, 0.015], [1.0, 1.01, 1.03], 1.03, 1.0, 0.95, [0.92, 0.95, 0.98]),
  // The Green Sea: deep humid greens, warm haze over the water.
  [ZoneId.Amazon]: g([0.0, 0.015, 0.0], [1.02, 1.04, 0.98], 1.05, 1.08, 0.9, [0.92, 0.96, 0.9]),
  // The Rhineland: cool green river light, a little silver mist on the water.
  [ZoneId.Rhine]: g([0.0, 0.005, 0.01], [0.99, 1.02, 1.03], 1.03, 1.06, 0.95, [0.95, 0.98, 1.0]),
  // Anatolia: warm dry light, apricot and dust, a soft haze over the plateau.
  [ZoneId.Anatolia]: g([0.015, 0.008, 0.0], [1.04, 1.01, 0.96], 1.04, 1.07, 0.97, [1.02, 0.98, 0.92]),
  // Poland: cool northern light, a little green in the shadows, gold on the rye.
  [ZoneId.Poland]: g([0.0, 0.006, 0.012], [1.0, 1.01, 1.03], 1.02, 1.05, 1.0, [0.99, 1.0, 1.03]),
  // France: soft, warm light with a touch of lavender in the shadows.
  [ZoneId.France]: g([0.006, 0.0, 0.012], [1.02, 1.0, 1.01], 1.02, 1.06, 0.99, [1.02, 0.99, 1.02]),
  // The Valley of Mexico: high, thin, golden light, deep blue shadows.
  [ZoneId.Mexico]: g([0.01, 0.006, 0.0], [1.03, 1.0, 0.98], 1.05, 1.08, 0.98, [1.03, 1.0, 0.95]),
  // Ayutthaya and Hạ Long Bay: warm, wet, golden haze over green water.
  [ZoneId.Ayutthaya]: g([0.01, 0.012, 0.0], [1.02, 1.02, 0.96], 1.03, 1.1, 0.7, [0.96, 0.98, 0.9]),
  // The Nile: hard white desert light, deep blue shadows, green by the river.
  [ZoneId.Nile]: g([0.012, 0.006, -0.004], [1.04, 1.0, 0.95], 1.06, 1.06, 0.9, [1.04, 0.99, 0.92]),
};

export const NEUTRAL: Grade = g([0, 0, 0], [1, 1, 1], 1, 1, 0, [1, 1, 1]);

export function gradeFor(zone: number): Grade {
  return GRADES[zone as ZoneId] ?? NEUTRAL;
}

/** Blend two grades (for crossing between lands, and to soften the grade at night). */
export function mixGrade(a: Grade, b: Grade, t: number): Grade {
  const m = (x: number, y: number): number => x + (y - x) * t;
  const v = (x: RGB, y: RGB): RGB => [m(x[0], y[0]), m(x[1], y[1]), m(x[2], y[2])];
  return { lift: v(a.lift, b.lift), gain: v(a.gain, b.gain), contrast: m(a.contrast, b.contrast), saturation: m(a.saturation, b.saturation), valley: m(a.valley, b.valley), valleyTint: v(a.valleyTint, b.valleyTint) };
}

/** Apply a grade to a colour (the same maths as the shader, for tests). */
export function applyGrade(c: RGB, gr: Grade): RGB {
  const out: RGB = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    let x = c[i] * gr.gain[i] + gr.lift[i] * (1 - c[i]);
    x = (x - 0.5) * gr.contrast + 0.5;
    out[i] = x;
  }
  const L = out[0] * 0.299 + out[1] * 0.587 + out[2] * 0.114;
  return out.map((x) => Math.min(1, Math.max(0, L + (x - L) * gr.saturation))) as RGB;
}

/**
 * The height valley fog fills to: the low quarter of the ground around the
 * player plus a few metres, so it pools in hollows and river valleys of any
 * land and never swallows the place you stand on a hilltop.
 */
export function valleyTop(heights: number[]): number {
  if (!heights.length) return -Infinity;
  const s = [...heights].sort((a, b) => a - b);
  const low = s[Math.floor(s.length * 0.25)];
  const high = s[Math.floor(s.length * 0.85)];
  // Flat land has no valleys: keep the fog a thin skin on the ground.
  return low + Math.min(9, Math.max(1.5, (high - low) * 0.3));
}

/** How thick the valley fog is now: thickest with the sun low (dawn, dusk), thinner at noon, gone in dust. */
export function valleyStrength(base: number, sunHeight: number, dust: number, inside: boolean): number {
  if (inside) return 0;
  const low = 1 - Math.min(1, Math.max(0, (sunHeight - 0.05) / 0.45));
  return Math.max(0, base * (0.45 + 0.55 * low) * (1 - dust));
}
