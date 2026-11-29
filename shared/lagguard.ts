import type { Look } from './look';
/**
 * Lag guard (H3): when the game keeps missing its frame budget even at the
 * lowest dynamic resolution, step the graphics down one notch at a time
 * until it holds. Pure, so the ladder and the decisions can be tested.
 */

export type QualityName = 'verylow' | 'low' | 'medium' | 'high' | 'ultra';

/** The settings the lag guard may change. */
export interface GraphicsKnobs {
  quality: QualityName;
  renderScale: number;
  shadows: boolean;
  crowdDensity: number;
  weather: boolean;
  /** The Living World look (R5): Realistic costs the most per pixel, so it gives way to Painted first. */
  worldLook?: Look;
}

export interface LagStep {
  /** What changed, for the toast ("Graphics lowered to Medium"). */
  label: string;
  patch: Partial<GraphicsKnobs>;
}

const LOWER: Record<QualityName, QualityName | null> = { ultra: 'high', high: 'medium', medium: 'low', low: null, verylow: null };
const NAME: Record<QualityName, string> = { ultra: 'Ultra', high: 'High', medium: 'Medium', low: 'Low', verylow: 'Very low' };

/**
 * The next lighter setting, or null when there is nothing left to give.
 * Quality comes down first (it moves the most), then crowds, shadows and
 * weather. Resolution goes last and never below RENDER_SCALE_FLOOR: a soft
 * picture costs more than the frames it buys (K1: laptops ended up at
 * 0.6 render scale × 0.6 dynamic resolution, a third of the pixels).
 */
export function nextLighter(k: GraphicsKnobs): LagStep | null {
  if (k.worldLook === 'realistic') return { label: 'Look set to Painted', patch: { worldLook: 'painted' } };
  const q = LOWER[k.quality];
  if (q) return { label: `Graphics lowered to ${NAME[q]}`, patch: { quality: q } };
  if (k.crowdDensity > 0.5) return { label: 'City crowds thinned', patch: { crowdDensity: 0.4 } };
  if (k.shadows) return { label: 'Shadows turned off', patch: { shadows: false } };
  if (k.weather) return { label: 'Weather effects turned off', patch: { weather: false } };
  // Very low (W5) strips detail, so it comes only after crowds, shadows and weather have gone.
  if (k.quality === 'low') return { label: `Graphics lowered to ${NAME.verylow}`, patch: { quality: 'verylow' } };
  if (k.renderScale > RENDER_SCALE_FLOOR + 0.01) return { label: 'Render scale lowered', patch: { renderScale: Math.max(RENDER_SCALE_FLOOR, Math.round((k.renderScale - 0.1) * 20) / 20) } };
  return null;
}

/** The lowest render scale the game chooses by itself (the player can still pick less). */
export const RENDER_SCALE_FLOOR = 0.9;
/**
 * The lowest dynamic resolution, and the lowest combined internal scale (render scale × dynamic). Kept high:
 * players read a soft picture as a blurry game (the characters' faces and the land lose their detail first).
 */
export const DYN_SCALE_FLOOR = 0.85;
export const INTERNAL_SCALE_FLOOR = 0.7;

/** The scale the 3D scene renders at, before the sharpening upscale to the screen. */
export function internalScale(renderScale: number, dynScale: number): number {
  return Math.max(Math.min(renderScale, INTERNAL_SCALE_FLOOR), renderScale * dynScale);
}

/** Seconds of sustained lag (already at the lowest dynamic resolution) before a step down. */
export const LAG_HOLD = 12;
/** After a step, let it settle this long before judging again. */
export const LAG_SETTLE = 8;

/**
 * Watches the smoothed frame time. `tick` returns true when the game should
 * take one step lighter: the frame time has stayed over budget for LAG_HOLD
 * seconds while dynamic resolution had nothing left to give.
 */
export class LagWatch {
  private over = 0;
  private settle = 0;
  /** Long stalls (over 250 ms) seen, for diagnostics. */
  hitches = 0;

  tick(dt: number, avgFrame: number, budget: number, resolutionAtFloor: boolean): boolean {
    if (dt >= 0.25) this.hitches++;
    if (this.settle > 0) {
      this.settle -= dt;
      return false;
    }
    // 20 % over budget counts as lag; a few slow frames do not.
    if (avgFrame > budget * 1.2 && resolutionAtFloor) this.over += dt;
    else this.over = Math.max(0, this.over - dt * 2);
    if (this.over < LAG_HOLD) return false;
    this.over = 0;
    this.settle = LAG_SETTLE;
    return true;
  }

  reset(): void {
    this.over = 0;
    this.settle = 0;
  }
}

/**
 * "Fix lag now": how many steps lighter to go straight away, from the
 * measured frame time against the budget. Each step buys roughly 30 %.
 */
export function stepsToFix(avgFrame: number, budget: number): number {
  const ratio = avgFrame / budget;
  if (ratio <= 1.05) return 0;
  return Math.min(6, Math.ceil(Math.log(ratio) / Math.log(1.3)));
}
