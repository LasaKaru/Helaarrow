/**
 * What's new (I2): the player-facing notes for each version, newest first.
 * The desktop build shows the entries newer than the version last played
 * after an update (and the browser build after a new deploy); the title
 * screen's What's new button shows them all. Add an entry with each release.
 */
export interface ChangelogEntry {
  version: string;
  /** Release date (YYYY-MM-DD). */
  date: string;
  title: string;
  items: string[];
}

export const CHANGELOG: readonly ChangelogEntry[] = [
  {
    version: '0.15.0',
    date: '2026-11-29',
    title: 'Real 3D heroes, a living cast, missions one by one',
    items: [
      'Play as heroes in full 3D: Kumara the forest ranger (the new starting hero), Arun, Elowen the elf and Mei, each with their own signature skill',
      'Everyone in the world is a 3D character now: village women, children and babies, fishermen, saffron monks, musicians, the city watch, old villagers and grandmothers',
      'New enemies in the warbands: goblin raiders with their axes, oni-masked samurai, a black ronin, armoured sellswords and old warrior captains, and ravens in the sky',
      'Companions: Rakta the demon lion and Kalu the warhorse. You start without one; pick one in the wardrobe and it fights the enemies that come near you',
      'New sights: market stalls, wild elephants you can ride and elephant statues, red torii gates, Kyōhana’s pagoda, a clock tower, old stone houses, horse-drawn carts, and a haunted door, a smithy and an armoured van at the mission sites',
      'Every land’s trees, rocks, mushrooms, fallen logs and wild flowers are new, and still change colour with the seasons',
      'Missions one by one: every mission and the training show your progress to 100%, the next mission opens when you reach it, and Level Complete shows what comes next and goes on by itself after 5 seconds unless you stay to explore',
      'A sharper picture: characters in full detail, the picture drawn at your screen’s own resolution, and the game never lowers it so far that it blurs',
      'Faster loading: the models are half the size, a land opens with its people ready, and the rest download while you play',
      'A new game icon',
    ],
  },
  {
    version: '0.14.0',
    date: '2026-11-24',
    title: 'The scroll coloured in',
    items: [
      'Anime: a fourth world look, with bright skies, clean lines and dressed stone',
      'Angkor coloured in like a painted scroll: its grass, ground, haze and water, the face towers of Bayon sculpted, and a lookout over the ruins',
      'Nila redrawn as the ranger in the feathered cap, and villagers, children and the masked warrior redrawn with more detail',
      'An illustrated title screen: the key art of the archer, brought to life',
      'Fixed: the story no longer stops at Act XVIII, and long banners wrap instead of running off the screen',
      'Safer online play: a security review fixed fifteen issues',
    ],
  },
  {
    version: '0.13.0',
    date: '2026-11-04',
    title: 'Festivals on the real calendar, a remixed New Game+',
    items: [
      'Live events follow the real calendar: Vesak, Poson, the Esala Perahera, Avurudu, Deepavali, Obon, Chuseok, the Lunar New Year and more, each with limited-time challenges, a seal, and a community goal everyone plays toward (Events in the menu)',
      'New Game+ is remixed: Yakshas come as different kinds, from new spots, with escorts, and every Warden fights a fourth phase, Ink Unbound',
      'The Scribe’s Test: an optional New Game+ difficulty with harder hits, a tighter perfect draw and no healing out of combat, for richer rewards and a seal for every Warden',
      'Photo mode pictures go straight to your Steam screenshots (desktop), and your best of the week can be featured in the game',
      'Steadier: the game now reports crashes it recovers from (when you share errors), and plays itself every night to catch leaks and slowdowns',
    ],
  },
  {
    version: '0.12.0',
    date: '2026-11-04',
    title: 'A new look and feel',
    items: [
      'Heroes and Yakshas move on real recorded motion: walks, runs, strafes, hit reactions and deaths, with feet that settle on slopes and heads that turn toward you',
      'Every hit lands harder: each weapon has its own freeze, camera kick and controller rumble, Yakshas die in many ways, and arrows quiver where they strike',
      'Each land has its own colour, mist gathers in the valleys, and water glitters in the sun',
      'Closer up, the ground has moss, cracks and ink stains, buildings carry moss and grime, and the grass grows thicker around you',
      'Recorded footsteps, landings, impacts and birdsong under the game\'s own sounds',
    ],
  },
  {
    version: '0.11.0',
    date: '2026-11-02',
    title: 'Deeper fights, sharper archery, choices that matter',
    items: [
      'Yakshas fight as squads: they flank you, packs ring and pounce, throwers duck behind cover and aim where you are going, and the badly hurt fall back, each family in its own way',
      'Wardens are set pieces: a weak point that moves each phase, an arena that turns against you, and a kneeling finish, land a headshot or a blade before it rises',
      'Trick shots: ricochets, pins, mid-air split shots, long shots, wind shots and skewers, each with bronze, silver and gold, plus a Focus streak for headshots and a wind gauge',
      'Choices change the world: three new decisions, cities that thrive or struggle, who survives, and five endings',
      'Six hand-written tales in the secret cities, each with its own people, a twist and a choice at the end',
    ],
  },
  {
    version: '0.10.2',
    date: '2026-11-02',
    title: 'The sounds of every land',
    items: [
      'Every land has its own ambience: koels and cicadas in Lanka, bell crickets in Yamato, magpies in Joseon, surf and gulls on the southern shore, a howling wind in the Himalaya',
      'Footsteps change with the ground: grass, stone, sand, snow, wood, gravel and water',
      'Swimming, diving, splashing and gliding sound real, and the world is muffled under the water',
      'New sounds when you pause, go down, rise again and reach a checkpoint',
      'Calmer music while you explore, ringing in a soft hall',
    ],
  },
  {
    version: '0.10.1',
    date: '2026-10-29',
    title: 'A voice for the story',
    items: [
      'The intro is now narrated: the Scribe tells the story in a deep, natural voice, and says the tagline as the title lands',
      'Every cutscene, mission briefing, recap and villain taunt is spoken, each character in their own voice',
      'Scenes wait for a line to finish, and the music dips while someone speaks',
      'In other languages you hear the English voices with your subtitles',
    ],
  },
  {
    version: '0.10.0',
    date: '2026-10-28',
    title: 'Steam co-op, gyro aim and the arrow cam',
    items: [
      'Play co-op with Steam friends: host on your PC and invite them from Steam, no game server needed',
      'Gyro aiming with DualSense, DualShock 4 and Switch Pro controllers',
      'Feel the bow: rumble builds as you draw and kicks on release, harder on a perfect shot',
      'Arrow cam: long headshots and wave-ending shots ride the arrow in slow motion',
    ],
  },
  {
    version: '0.9.1',
    date: '2026-10-28',
    title: 'A sharper picture and smoother play',
    items: [
      'No more blurry picture on laptops: the game keeps the screen\'s resolution and sharpens the scene when it renders smaller',
      'Graphics start from your graphics card (Intel, AMD, NVIDIA, Apple and more), shown in Settings › Graphics with a new Sharpness slider',
      'Fights no longer stall on new effects, arrows or Yakshas: they are kept and reused',
      'Characters stand out with a painted rim of light',
      'Playtest fixes: no Yakshas during the tutorial, no respawning into a pack, a title menu that fits small screens, the tutorial in your language',
    ],
  },
  {
    version: '0.9.0',
    date: '2026-10-28',
    title: 'Cinematics: the story told like a film',
    items: [
      'Story scenes are acted out: quest-givers walk up and talk, and the camera cuts over the shoulder and pushes in',
      'Every checkpoint, mission briefing, mission start and finish has its own short scene',
      'Wardens, champions and the Red Quill villains make an entrance under their name cards',
      'The first visit to each of the 15 lands opens with a flyover of its landmarks',
      'A new title intro, and “Previously…” when you continue a save',
      'Settings › Accessibility › Cutscenes: all scenes, story only, or off; plus subtitle size and backdrop',
    ],
  },
  {
    version: '0.8.0',
    date: '2026-10-28',
    title: 'Three new acts, from Ravana’s Kingdom to the reefs of the south',
    items: [
      'The story is now 57 levels: Acts X, XI and XII, each with a new land, fifteen missions and a Warden',
      'Ravana’s Kingdom: Ravana Falls, the cave in the cliff, and the Dandu Monara, a peacock chariot you can fly',
      'The Hill Country: Kandy and the Temple of the Tooth, the full Esala Perahera round the lake, and Sri Pada by lantern light to the sunrise',
      'The Southern Shore: a jeep safari in Yala with leopards and elephants, the salt pans, and Swami Rock over the surf',
      'Diving: crouch in deep water to swim down to the coral garden and the Trincomalee wreck, and watch your breath',
      'Better light and water: sun shafts, soft shadows and reflections (Settings › Graphics › Light effects)',
      'Thicker grass that parts as you walk through it, and more detail on the ground',
    ],
  },
  {
    version: '0.7.0',
    date: '2026-10-27',
    title: 'Levels, a fuller world and a safer game',
    items: [
      'The story is now 45 levels with checkpoints, star ratings and a level map',
      'Every level hides an ink seal, and a daily streak pays a reward each day',
      'Bigger secret cities, and countryside between them: farms, ruins, camps, shrines and forests',
      'The game recovers from errors, lowers graphics by itself when it runs slowly, and gets you unstuck',
      'Settings › Troubleshooting: fix lag, reset graphics, Safe Mode, check saves and copy diagnostics',
      'The desktop game updates itself: updates download in the background and install when you restart',
      'HelaO2 presents: the studio card, credits and a signed Windows installer',
    ],
  },
];

/** Compare two versions ("1.2.3", "1.3.0-beta.2"): negative when a is older. */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string): { nums: number[]; pre: string | null } => {
    const [main, ...rest] = String(v).trim().replace(/^v/, '').split('-');
    return { nums: main.split('.').map((n) => Number.parseInt(n, 10) || 0), pre: rest.length ? rest.join('-') : null };
  };
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d) return d;
  }
  // A pre-release comes before its release: 1.0.0-beta < 1.0.0.
  if (x.pre === y.pre) return 0;
  if (x.pre === null) return 1;
  if (y.pre === null) return -1;
  return x.pre.localeCompare(y.pre, undefined, { numeric: true });
}

/** Entries newer than `last` up to and including `current`; none on a first run (no `last`). */
export function newSince(last: string | null, current: string, log: readonly ChangelogEntry[] = CHANGELOG): ChangelogEntry[] {
  if (!last || compareVersions(current, last) <= 0) return [];
  return log.filter((e) => compareVersions(e.version, last) > 0 && compareVersions(e.version, current) <= 0);
}
