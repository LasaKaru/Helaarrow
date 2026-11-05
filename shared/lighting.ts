/**
 * Lighting and water effects (I9), all inside the one ink post pass so they
 * cost no extra scene renders:
 *  - sun shafts: rays of light from the sun through gaps between trees,
 *    towers and hills, as a pale gold wash;
 *  - soft ambient shadows: a light ink wash in creases and contact points
 *    (screen-space ambient occlusion from the depth buffer);
 *  - reflective water: lakes, rivers and the sea mirror the sky, the hills
 *    and the landmarks (screen-space reflections), broken up by ripples and
 *    stronger at grazing angles (Fresnel);
 *  - depth of field in cutscenes: what the shot looks at stays sharp.
 * How much of each depends on the graphics quality, and Settings › Graphics
 * can turn them all off. Pure data and helpers, so tests can check them.
 */
/** Graphics quality presets (src/game/Settings). */
export type Quality = 'verylow' | 'low' | 'medium' | 'high' | 'ultra';

export interface LightFx {
  /** Sun shaft strength (0 off). */
  shafts: number;
  /** Ray samples toward the sun. */
  shaftSamples: number;
  /** Ambient occlusion strength (0 off). */
  ao: number;
  /** Depth samples per pixel for ambient occlusion. */
  aoSamples: number;
  /** Water reflection strength (0 off). */
  reflect: number;
  /** March steps for a reflection ray. */
  reflectSteps: number;
  /** Depth of field in cutscenes. */
  dof: boolean;
}

export const LIGHT_FX: Record<Quality, LightFx> = {
  verylow: { shafts: 0, shaftSamples: 0, ao: 0, aoSamples: 0, reflect: 0, reflectSteps: 0, dof: false },
  low: { shafts: 0, shaftSamples: 0, ao: 0, aoSamples: 0, reflect: 0.35, reflectSteps: 0, dof: false },
  medium: { shafts: 0.55, shaftSamples: 12, ao: 0.35, aoSamples: 6, reflect: 0.75, reflectSteps: 10, dof: true },
  high: { shafts: 0.75, shaftSamples: 18, ao: 0.5, aoSamples: 8, reflect: 0.85, reflectSteps: 14, dof: true },
  ultra: { shafts: 0.9, shaftSamples: 24, ao: 0.65, aoSamples: 12, reflect: 1, reflectSteps: 20, dof: true },
};

/** Everything off: Settings › Graphics › Light effects unticked (water still gets its sky tint). */
export const NO_FX: LightFx = { shafts: 0, shaftSamples: 0, ao: 0, aoSamples: 0, reflect: 0.35, reflectSteps: 0, dof: false };

/** The effects for a quality, or none when the player turned them off. */
export function lightFx(quality: Quality, enabled: boolean): LightFx {
  return enabled ? LIGHT_FX[quality] : NO_FX;
}

/**
 * How strong the sun shafts are this frame (0–1): the sun must be in front of
 * the camera, up in the sky, near enough to the screen to throw rays into it,
 * and not hidden by night, rain or mist.
 *  - `uv`: the sun's position on screen (0–1; may lie outside it),
 *  - `inFront`: the sun is in front of the camera,
 *  - `height`: the sun direction's y (0 at the horizon, 1 overhead),
 *  - `murk`: 0 clear … 1 night / heavy rain / thick mist.
 */
export function shaftStrength(uv: { x: number; y: number }, inFront: boolean, height: number, murk: number): number {
  if (!inFront || height <= 0.02) return 0;
  // Fade as the sun leaves the screen (fully off half a screen beyond the edge).
  const off = Math.max(Math.max(0, -uv.x, uv.x - 1), Math.max(0, -uv.y, uv.y - 1));
  const onScreen = Math.max(0, 1 - off * 2);
  // Low suns throw the longest, strongest rays; a sun overhead throws few you can see.
  const low = Math.min(1, height / 0.08) * (1 - Math.max(0, height - 0.55) * 1.4);
  return Math.max(0, Math.min(1, onScreen * low * (1 - murk)));
}

/** Depth of field for a cutscene shot: focus on what the camera looks at, with a range that grows with distance. */
export function dofFocus(distance: number): { focus: number; range: number } {
  const focus = Math.max(1, distance);
  return { focus, range: Math.max(4, focus * 0.45) };
}
