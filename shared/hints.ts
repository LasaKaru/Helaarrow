/**
 * Stealth field guide (README §8.6): one-time contextual hints that teach
 * sneaking, hiding, takedowns, viewpoints, leaps of faith and rescue raids
 * the first time each situation comes up in a secret city.
 */

export type HintId = 'city' | 'sentry' | 'hide' | 'takedown' | 'viewpoint' | 'leap' | 'raid' | 'spotted' | 'distract' | 'body';

export interface HintDef {
  id: HintId;
  title: string;
  /** Body text; [KEY:action] is replaced with the bound key. */
  text: string;
}

export const HINTS: Record<HintId, HintDef> = {
  city: { id: 'city', title: 'A secret city', text: 'Townsfolk live here. Keep Yakshas away from them, and climb the tallest towers to see the whole city.' },
  sentry: { id: 'sentry', title: 'Sentries', text: 'Guards patrol and must notice you first. Hold [KEY:crouch] to sneak — a ? fills over a sentry as it notices you. Stay out of its view cone.' },
  hide: { id: 'hide', title: 'Hiding', text: 'Crouch inside a hay cart to vanish, or walk slowly with a crowd of townsfolk to blend in.' },
  takedown: { id: 'takedown', title: 'Silent takedown', text: 'Press [KEY:melee] behind a Yaksha (or one that has not seen you) to take it down without a sound. Drop onto one from above for an air assassination.' },
  viewpoint: { id: 'viewpoint', title: 'Viewpoints', text: 'Climb to the beam at the top of the tower and press [KEY:interact] to synchronise. It reveals the shrines on your map.' },
  leap: { id: 'leap', title: 'Leap of faith', text: 'Jump off the summit beam — you will dive into the hay cart below without a scratch.' },
  raid: { id: 'raid', title: 'Rescue raid', text: 'Townsfolk are caged around the ring street. Hold [KEY:interact] at each lock before the timer runs out. Guards first, or sneak past them.' },
  spotted: { id: 'spotted', title: 'Spotted!', text: 'A red ! means a sentry is hunting you and calling its friends. Break line of sight and hide, and it will give up.' },
  distract: { id: 'distract', title: 'Distractions', text: 'Press [KEY:whistle] to whistle, or throw a stone with [KEY:throwStone], to lure a sentry away from its post.' },
  body: { id: 'body', title: 'Ink stains and alarm bells', text: 'A banished sentry leaves an ink stain. Guards that find one search the area. Stand on it and hold [KEY:interact] to scatter it. Cut alarm-bell ropes before guards can ring them.' },
};

export const HINT_ORDER: HintId[] = ['city', 'sentry', 'hide', 'takedown', 'distract', 'body', 'viewpoint', 'leap', 'raid', 'spotted'];

/** Fill [KEY:action] placeholders. */
export function hintText(def: HintDef, key: (action: string) => string): string {
  return def.text.replace(/\[KEY:(\w+)\]/g, (_, a: string) => `<b>${key(a)}</b>`);
}

/** Parse the stored seen-set. */
export function parseSeen(raw: unknown): Set<HintId> {
  const out = new Set<HintId>();
  if (Array.isArray(raw)) for (const v of raw) if (typeof v === 'string' && v in HINTS) out.add(v as HintId);
  return out;
}
