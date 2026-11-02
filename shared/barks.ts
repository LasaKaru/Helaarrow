/**
 * Spoken bark lines (README §21.3). Yakshas shout when they spot, lose or
 * fight you; townsfolk greet, panic and thank; allies cheer. The audio side
 * speaks them with the Web Speech API and shows them as speech bubbles.
 */

export type VoiceKind = 'yaksha' | 'brute' | 'warden' | 'man' | 'woman' | 'elder' | 'child' | 'ally';

export type BarkKey =
  | 'spot' | 'search' | 'lost' | 'attack' | 'hurt' | 'death' | 'alarm' | 'taunt'
  | 'greet' | 'panic' | 'thanks' | 'cower' | 'merchant' | 'gossip'
  | 'cheer' | 'rescue' | 'flee' | 'body' | 'lure' | 'herald'
  | 'squad' | 'retreat';

export const BARKS: Record<BarkKey, readonly string[]> = {
  spot: ['Halt, you wretched worm!', 'Hey, you!', 'Stop right there!', 'There! The archer!', 'Intruder!', 'I see you, little scribe!', 'You’ll go no further!', 'Fresh ink to spill!'],
  search: ['Where did it go?', 'Come out, come out…', 'I smell ink…', 'Show yourself!', 'Was that the wind?', 'Something moved over there…'],
  lost: ['Lost it. Back to your post.', 'Bah… nothing.', 'Must have been a rat.', 'It slipped away.'],
  attack: ['Die!', 'Crush you!', 'Raaagh!', 'Into the ink with you!', 'Got you now!'],
  hurt: ['Argh!', 'You’ll pay for that!', 'Gah!', 'That stings!'],
  death: ['Nooo…', 'The ink… burns…', 'Masters… forgive…', 'Unwritten…'],
  alarm: ['To arms! To arms!', 'Sound the drums!', 'The archer is here!', 'All of you, with me!'],
  taunt: ['I’ll grind your bones to ink!', 'Little archer… come closer.', 'Your banner will burn!', 'Run, scribe. Run!'],
  greet: ['Good day, archer.', 'Ayubowan!', 'Lovely weather for it.', 'Mind the cobbles.', 'Bless you for coming.', 'Morning!', 'Safe roads, friend.'],
  panic: ['Help! Somebody help!', 'Yakshas! Run!', 'Save us, archer!', 'They’re here! Hide!', 'Get away from me!', 'Please, no!'],
  thanks: ['Thank you, archer!', 'Bless your bow!', 'I owe you my life.', 'You saved us!', 'I’ll never forget this.'],
  cower: ['Don’t hurt me…', 'Please… please…', 'Stay away…'],
  merchant: ['Wares for the weary!', 'Fresh bread! Fresh bread!', 'Best prices in Hela!', 'Ink, quills and parchment!', 'Tea! Hot tea!'],
  gossip: ['Have you heard? The masks are breaking.', 'They say the spire sees the whole valley.', 'My cousin swears he saw a giant walking.', 'The old scribe never sleeps, you know.'],
  cheer: ['Nice shot!', 'The banner is ours!', 'Well struck!', 'Ha! That one won’t get up.'],
  rescue: ['You came for us!', 'Quickly, before they come back!', 'The cage! Break the cage!'],
  herald: ['Hear ye, hear ye! The watch seeks a hooded archer!', 'A reward for news of the archer!', 'Lock your doors — a stranger walks the streets!', 'By order of the magistrate: report all archers!'],
  body: ['Who did this?!', 'Someone has been here…', 'Ink on the cobbles — the archer!', 'Find them! They cannot be far!'],
  lure: ['What was that?', 'Who’s there?', 'Hm? Over there…', 'I heard something.'],
  flee: ['You will never take me alive!', 'Guards! Guards!', 'Not today, archer!', 'The Quill must hear of this!', 'Hold them off, you fools!'],
  squad: ['Surround them!', 'Go round — cut them off!', 'Flank the archer!', 'Together, now!', 'Close the circle!'],
  retreat: ['Fall back!', 'Pull back, pull back!', 'Regroup!', 'I need ink…'],
};

/** Who says which keys (picked at random from the matching list). */
export const VOICE_OF: Record<VoiceKind, { pitch: number; rate: number; female: boolean; growl: number }> = {
  yaksha: { pitch: 0.35, rate: 0.9, female: false, growl: 0.9 },
  brute: { pitch: 0.1, rate: 0.75, female: false, growl: 0.6 },
  warden: { pitch: 0.05, rate: 0.7, female: false, growl: 0.45 },
  man: { pitch: 0.95, rate: 1.0, female: false, growl: 0 },
  woman: { pitch: 1.2, rate: 1.02, female: true, growl: 0 },
  elder: { pitch: 0.8, rate: 0.85, female: false, growl: 0 },
  child: { pitch: 1.8, rate: 1.1, female: true, growl: 0 },
  ally: { pitch: 1.05, rate: 1.05, female: false, growl: 0 },
};

/** Barks are heard out to this many metres (louder up close). */
export const BARK_RANGE = 45;

/** Pick a line, avoiding the one used last time for this key. */
export function pickLine(key: BarkKey, rand: () => number, last?: string): string {
  const list = BARKS[key];
  if (list.length === 1) return list[0];
  let line = list[Math.floor(rand() * list.length)];
  if (line === last) line = list[(list.indexOf(line) + 1) % list.length];
  return line;
}

/** Loudness 0..1 for a speaker at distance d. */
export function barkVolume(d: number): number {
  return d >= BARK_RANGE ? 0 : Math.min(1, 1.15 - d / BARK_RANGE);
}
