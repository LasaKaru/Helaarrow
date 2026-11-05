import { CHAPTERS } from './story';
/**
 * Achievements (README §16.3): lifetime goals over a profile's stats.
 * Pure data and a checker; the game counts stats and calls `newlyUnlocked`.
 */
export type LifeStat =
  | 'banish' | 'headshot' | 'perfect' | 'reaction' | 'combo' | 'banner' | 'warden' | 'colossus' | 'mask'
  | 'mission' | 'chapter' | 'craft' | 'upgrade' | 'parkour' | 'wallrun' | 'roll' | 'drive' | 'altitude'
  | 'swim' | 'train' | 'photo' | 'sigil' | 'paint' | 'wave' | 'level' | 'heroes' | 'challenge' | 'festival' | 'codex'
  | 'saved' | 'assassinate' | 'sync' | 'leap' | 'city' | 'sink' | 'harbour' | 'mastery' | 'rival'
  | 'ricochet' | 'pin' | 'split' | 'longshot' | 'windshot' | 'skewer' | 'streak';

export interface AchievementDef {
  id: string;
  name: string;
  icon: string;
  text: string;
  stat: LifeStat;
  goal: number;
  /** Hidden until unlocked. */
  secret?: boolean;
}

const A = (id: string, icon: string, name: string, text: string, stat: LifeStat, goal: number, secret = false): AchievementDef => ({ id, icon, name, text, stat, goal, secret });

export const ACHIEVEMENTS: readonly AchievementDef[] = [
  A('first-stroke', '🖌', 'First Stroke', 'Banish your first Yaksha', 'banish', 1),
  A('hundred', '💯', 'Hundred Strokes', 'Banish 100 Yakshas', 'banish', 100),
  A('ink-storm', '🌪', 'Ink Storm', 'Banish 1,000 Yakshas', 'banish', 1000),
  A('eye', '🎯', 'Eye of the Archer', 'Land 100 headshots', 'headshot', 100),
  A('calligrapher', '✒', 'Calligrapher', 'Loose 200 perfect-draw arrows', 'perfect', 200),
  A('alchemist', '⚗', 'Alchemist', 'Set off 50 ink reactions', 'reaction', 50),
  A('flowing', '🌊', 'Flowing Brush', 'Chain an ink combo of ×5', 'combo', 5),
  A('blue-again', '🏳', 'Blue Again', 'Reclaim a banner site', 'banner', 1),
  A('all-blue', '🔵', 'Every Banner Blue', 'Reclaim 9 banner sites', 'banner', 9),
  A('wardenbreaker', '👹', 'Wardenbreaker', 'Defeat a Zone Warden', 'warden', 1),
  A('three-lands', '👑', 'Lord of Three Lands', 'Defeat three Zone Wardens', 'warden', 3),
  A('four-lands', '🏰', 'Lord of the North', 'Defeat four Zone Wardens', 'warden', 4),
  A('six-lands', '⛩', 'Lord of the Eastern Road', 'Defeat all six Zone Wardens', 'warden', 6),
  A('giant-slayer', '🗿', 'Giant Slayer', 'Bring down the walking Colossus', 'colossus', 1),
  A('mask-collector', '🎭', 'Mask Collector', 'Shatter 25 Sanni masks', 'mask', 25),
  A('helping-hand', '🤝', 'Helping Hand', 'Complete 10 missions', 'mission', 10),
  A('scroll', '📜', 'The Scroll Is Finished', 'Complete the story', 'chapter', CHAPTERS.length),
  A('artisan', '🔨', 'Artisan', 'Craft or upgrade 20 times', 'craft', 20),
  A('masterwork', '⭐', 'Masterwork', 'Upgrade a piece of gear to +5', 'upgrade', 5),
  A('freerunner', '🏃', 'Freerunner', 'Vault, mantle, climb or wall-run 100 times', 'parkour', 100),
  A('wall-walker', '🧱', 'Wall Walker', 'Wall-run 25 times', 'wallrun', 25),
  A('hard-landing', '🍂', 'Hard Landing', 'Roll out of 10 long falls', 'roll', 10),
  A('road-trip', '🛺', 'Road Trip', 'Travel 10 km by vehicle', 'drive', 10000),
  A('clouds', '🎈', 'Above the Clouds', 'Fly a balloon 100 m above the ground', 'altitude', 100),
  A('river', '🏊', 'River Crossing', 'Swim for 30 seconds', 'swim', 30),
  A('night-mail', '🚂', 'Night Mail', 'Ride the Nine Arch train', 'train', 1),
  A('shutterbug', '📷', 'Shutterbug', 'Capture 5 photos', 'photo', 5),
  A('sigil-scribe', '✍', 'Sigil Scribe', 'Cast 25 Brush Sigils', 'sigil', 25),
  A('world-painter', '🎨', 'World Painter', 'Paint 20 bridges or vines', 'paint', 20),
  A('unbroken', '🛡', 'Unbroken', 'Reach wave 20 in Endless Siege', 'wave', 20),
  A('master', '🌟', 'Master of the Brush', 'Raise a hero to level 30', 'level', 30),
  A('legend', '👑', 'Living Legend', 'Raise a hero to level 40', 'level', 40),
  A('adept', '⚔', 'Adept', 'Reach mastery rank 3 with any weapon or ink', 'mastery', 3),
  A('vermilion', '🏹', 'The Vermilion Arrow', 'Drive Akane off for the first time', 'rival', 1),
  A('last-page', '📜', 'The Last Page', 'Win the final duel against Akane', 'rival', 5),
  A('grandmaster', '🏵', 'Grandmaster', 'Reach the top mastery rank with any weapon or ink', 'mastery', 5),
  A('six-paths', '♾', 'Six Paths', 'Play as six different heroes', 'heroes', 6),
  A('devotion', '📅', 'Daily Devotion', 'Complete 10 challenges', 'challenge', 10),
  A('festival', '🏮', 'Festival Lights', 'Take part in a festival', 'festival', 1),
  A('archivist', '📚', 'Archivist', 'Fill half of the Lore Codex', 'codex', 50),
  A('stormcaller', '⚡', 'Stormcaller', 'Chain an ink combo of ×10', 'combo', 10, true),
  A('guardian', '🛡', 'Guardian of the Streets', 'Save 10 townsfolk', 'saved', 10),
  A('hero-of-hela', '🏰', 'Hero of Hela', 'Save 50 townsfolk', 'saved', 50),
  A('unseen', '🗡', 'Unseen Blade', 'Perform 25 silent takedowns', 'assassinate', 25),
  A('birds-eye', '🦅', 'Bird’s-Eye', 'Synchronise 4 viewpoints', 'sync', 4),
  A('leap-of-faith', '🪂', 'Leap of Faith', 'Dive from a viewpoint into a hay cart', 'leap', 1),
  A('hidden-cities', '🗺', 'Hidden Cities', 'Discover four secret cities', 'city', 4, true),
  A('six-cities', '🏯', 'Atlas of Cities', 'Discover all six secret cities', 'city', 6, true),
  A('harbour-master', '⚓', 'Harbour Master', 'Beat back a smuggler raid on Galle harbour', 'harbour', 1),
  A('broadside', '💥', 'Broadside', 'Sink 25 smuggler boats', 'sink', 25),
];

/** Stats that keep their maximum instead of adding up. */
export const MAX_STATS: ReadonlySet<LifeStat> = new Set<LifeStat>(['combo', 'upgrade', 'altitude', 'wave', 'level', 'heroes', 'codex', 'chapter', 'city', 'mastery', 'rival', 'streak']);

/** Achievements whose goals are met by `stats` but are not yet in `unlocked`. */
export function newlyUnlocked(stats: Partial<Record<LifeStat, number>>, unlocked: ReadonlySet<string>): AchievementDef[] {
  return ACHIEVEMENTS.filter((a) => !unlocked.has(a.id) && (stats[a.stat] ?? 0) >= a.goal);
}
