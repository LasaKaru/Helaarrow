/**
 * Recorded sound layer (P5). Real recordings mixed over the synthesised
 * sounds: synthesis keeps the variety and the surface character, recordings
 * add the weight. Files live in public/sfx; every one shipped is CC0.
 *
 * Shipped (Kenney starter kits, CC0 1.0, https://kenney.nl):
 *  - step-1..8: footsteps cut from a walking recording,
 *  - land: a landing thud,
 *  - impact: a heavy impact (low-passed), the body of hits and slams,
 *  - wood: a wooden crack, for arrows striking wood and props,
 *  - birds: an outdoor bed of birdsong (high-passed so only the birds remain).
 *
 * Drop-in slots: put more CC0 recordings in public/sfx and list them in
 * public/sfx/extra.json as { "bow": ["bow-1.ogg"], ... }. Any slot below
 * plays its recordings as soon as they are listed; empty slots stay silent
 * and the synthesised sound plays alone.
 */
import type { Surface } from './soundscape';

export type SampleId = 'step' | 'land' | 'impact' | 'wood' | 'birds' | 'bow' | 'arrowHit' | 'whoosh' | 'bodyFall';

export const SAMPLES: Record<SampleId, string[]> = {
  step: ['step-1.ogg', 'step-2.ogg', 'step-3.ogg', 'step-4.ogg', 'step-5.ogg', 'step-6.ogg', 'step-7.ogg', 'step-8.ogg'],
  land: ['land.ogg'],
  impact: ['impact.ogg'],
  wood: ['wood.ogg'],
  birds: ['birds.ogg'],
  // Drop-in slots (empty until recordings are added through extra.json).
  bow: [],
  arrowHit: [],
  whoosh: [],
  bodyFall: [],
};

export const SAMPLE_IDS = Object.keys(SAMPLES) as SampleId[];

/** Merge a drop-in list (public/sfx/extra.json) into the manifest: known slots only, .ogg/.mp3/.wav files only, no paths. */
export function mergeExtra(base: Record<SampleId, string[]>, extra: unknown): Record<SampleId, string[]> {
  const out = Object.fromEntries(SAMPLE_IDS.map((id) => [id, [...base[id]]])) as Record<SampleId, string[]>;
  if (!extra || typeof extra !== 'object') return out;
  for (const [id, files] of Object.entries(extra as Record<string, unknown>)) {
    if (!(SAMPLE_IDS as string[]).includes(id) || !Array.isArray(files)) continue;
    for (const f of files) {
      if (typeof f === 'string' && /^[\w.-]+\.(ogg|mp3|wav)$/i.test(f) && !out[id as SampleId].includes(f)) out[id as SampleId].push(f);
    }
  }
  return out;
}

/** Pick a variant, never the same one twice running when there is a choice. */
export function pickVariant(n: number, last: number, rnd: number): number {
  if (n <= 1) return 0;
  const i = Math.floor(rnd * (n - 1));
  return i >= last ? i + 1 : i;
}

/**
 * How a recorded footstep sits under each surface's synthesised one: its
 * level, pitch and how much of its top end is kept (Hz). The recording is a
 * shoe on firm ground, so it leads on stone and wood and stays under the
 * swish of grass, sand and snow; water has none.
 */
export function stepLayer(s: Surface): { gain: number; rate: number; cutoff: number } {
  switch (s) {
    case 'stone': return { gain: 0.9, rate: 1.08, cutoff: 9000 };
    case 'wood': return { gain: 0.85, rate: 0.96, cutoff: 6000 };
    case 'gravel': return { gain: 0.7, rate: 0.94, cutoff: 7000 };
    case 'dirt': return { gain: 0.65, rate: 0.9, cutoff: 3500 };
    case 'paper': return { gain: 0.45, rate: 1.1, cutoff: 6000 };
    case 'grass': return { gain: 0.45, rate: 0.9, cutoff: 2200 };
    case 'leaves': return { gain: 0.4, rate: 0.92, cutoff: 2600 };
    case 'sand': return { gain: 0.3, rate: 0.85, cutoff: 1600 };
    case 'snow': return { gain: 0.3, rate: 0.82, cutoff: 1800 };
    case 'water': return { gain: 0, rate: 1, cutoff: 1000 };
  }
}
