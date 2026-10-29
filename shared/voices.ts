import type { VoiceKind } from './barks';

/**
 * Who sounds like what in cutscenes (README §21.3): the Scribe narrates in
 * an old storyteller's voice, wardens rumble, and every named character
 * gets a man's, woman's or elder's voice. Unknown speakers default to a man.
 */
const SPEAKERS: Record<string, VoiceKind> = {
  'The Scribe': 'elder',
  'Old Scribe Piyal': 'elder',
  'Archivist Rhea': 'woman',
  'Leela': 'woman',
  'Ada': 'woman',
  'Isla': 'woman',
  'Isla MacRae': 'woman',
  'Lady Hester Vane': 'woman',
  'Morwen, the Grey Lady': 'woman',
  'Widow Agnes': 'elder',
  'Old Elspeth': 'elder',
  'Fergus the Piper': 'man',
  'Edmund': 'man',
  'Brother Malverne': 'elder',
  'Captain Varga': 'man',
  'Lord Ashgrave': 'warden',
  'Thane Corrach': 'brute',
  'Maha Kola, Zone Warden': 'warden',
  'Mahasona, Lord of the Lion Gate': 'warden',
  'The Ash Gladiator': 'warden',
  'The Cailleach, Winter Warden': 'warden',
};

/** Women's titles and words for women. */
const FEMALE_WORD = /\b(lady|widow|queen|princess|sister|mother|grandmother|mrs|miss|maiden|boatwoman|fisherwoman|hostess|okami|apsara|witch|yakinni|nona|amma|daw|ma)\b/i;

/**
 * Women's names in the cast (story, quest-givers and townsfolk): matched
 * as whole words, so "Kumari the Fisherwoman" and "Kumari the Tracker" both
 * count. Monks are always men, whatever the name ("Bhikkhu Sumana").
 */
const FEMALE_NAMES = new Set([
  'rhea', 'leela', 'ada', 'hester', 'isla', 'morwen', 'agnes', 'elspeth', 'gwen', 'farah', 'nalini', 'amaya', 'nila', 'dilani', 'margo',
  'nimali', 'kumari', 'ayesha', 'mala', 'ama', 'padma', 'menaka', 'malini', 'chitra', 'kamala', 'ratna', 'kanthi', 'chamari', 'devika',
  'siriyawathi', 'dulani', 'senani', 'menike', 'tomoe', 'akane', 'hana', 'sayo', 'oyuki', 'fumi', 'chiyo', 'natsu', 'orihime', 'rin',
  'seo-yeon', 'seo-ah', 'ha-eun', 'gyeong-ja', 'bok-sun', 'soon-ja', 'aigerim', 'farida', 'nilufar', 'shirin', 'gulnara', 'chenda',
  'srey', 'bopha', 'nary', 'drolma', 'pema', 'dolma', 'chimi', 'thiri', 'mya', 'hla', 'ei', 'lin',
]);

const MEN_ONLY = /\b(monk|bhikkhu|thero|lama|brother|lord|sir|king|master|captain|father)\b/i;

/** A speaker's sex, for casting a voice: 'f' for the women of the cast, else 'm'. */
export function speakerGender(name: string): 'f' | 'm' {
  const known = SPEAKERS[name];
  if (known === 'woman') return 'f';
  if (MEN_ONLY.test(name)) return 'm';
  if (FEMALE_WORD.test(name)) return 'f';
  const words = name.toLowerCase().split(/[\s,’']+/);
  return words.some((w) => FEMALE_NAMES.has(w)) ? 'f' : 'm';
}

export function speakerVoice(name: string): VoiceKind {
  const known = SPEAKERS[name];
  if (known) return known;
  if (/warden|yaksha|demon/i.test(name)) return 'warden';
  if (/^old\b|elder|grand/i.test(name)) return 'elder';
  return speakerGender(name) === 'f' ? 'woman' : 'man';
}

/** Seconds a line takes to say at normal pace (subtitles and lip movement). */
export function lineSeconds(text: string): number {
  return 0.6 + text.length * 0.06;
}
