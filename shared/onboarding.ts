/**
 * The first hour (G28). The open-world systems arrive one at a time with
 * the story instead of all at once in the first minutes: world events once
 * the prologue is done, warband patrols and hunting after the first trial,
 * taming after the Meadow Warden, disasters from Act II. Each gets a
 * field-guide card the first time it opens. A finished story, New Game+
 * or 90 minutes on the save opens everything (for players who wander off
 * the story). Pure rules shared by the game and tests.
 */
export type Feature = 'events' | 'patrols' | 'hunting' | 'taming' | 'disasters' | 'outlaws';

export interface FeatureDef {
  /** Story chapter index (0 = the prologue) the feature opens at. */
  chapter: number;
  title: string;
  text: string;
}

export const FEATURES: Record<Feature, FeatureDef> = {
  events: { chapter: 1, title: 'The land stirs', text: 'Now and then something happens out in the land: a caravan under attack, a fallen messenger, a festival. Watch the top of the screen and ride to it for a reward.' },
  patrols: { chapter: 2, title: 'Yaksha warbands', text: 'Land around an unfreed Yaksha camp belongs to its warband, and its patrols hunt archers. Free the camp and the land is yours — prices drop and the patrols stop — but the Yakshas will march to take it back.' },
  hunting: { chapter: 2, title: 'Tracks in the grass', text: 'Fresh prints appear near villages each morning. Follow the trail with the wind in your face, crouch to stay quiet, and dress your kill for meat, hides and trophies.' },
  taming: { chapter: 3, title: 'Wild herds', text: 'Wild horses and elephants roam the open land. Crouch to approach one, hold to soothe it, then climb on and lean against its bucking. Tamed mounts come when you whistle.' },
  outlaws: { chapter: 3, title: 'Roadside camps', text: 'Not every enemy is a Yaksha. Highwaymen, sellswords, poachers and the Red Quill camp beside the roads: archers who shoot back, shield-bearers, captains. Scatter a camp for shards; someone new moves in later.' },
  disasters: { chapter: 4, title: 'When the land turns', text: 'Wildfires, earthquakes, sandstorms and avalanches strike from time to time. Dream ink puts out fires; stay off the slopes in a quake; get clear of falling snow. Ride one out for a reward.' },
};

/** Minutes on a save after which everything is open, story or not. */
export const OPEN_AFTER_MINUTES = 90;

export interface Progress {
  chapter: number;
  storyDone: boolean;
  ngPlus: number;
  minutes: number;
}

export function unlocked(f: Feature, p: Progress): boolean {
  return p.storyDone || p.ngPlus > 0 || p.minutes >= OPEN_AFTER_MINUTES || p.chapter >= FEATURES[f].chapter;
}

/** Features open now that haven't been introduced yet, in the order they open. */
export function toIntroduce(p: Progress, seen: ReadonlySet<Feature>): Feature[] {
  return (Object.keys(FEATURES) as Feature[]).filter((f) => !seen.has(f) && unlocked(f, p)).sort((a, b) => FEATURES[a].chapter - FEATURES[b].chapter);
}

export function parseSeenFeatures(raw: unknown): Set<Feature> {
  const out = new Set<Feature>();
  if (Array.isArray(raw)) for (const v of raw) if (typeof v === 'string' && v in FEATURES) out.add(v as Feature);
  return out;
}
